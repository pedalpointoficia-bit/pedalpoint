import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import type {
  ActiveSessionInfo,
  AdminStats,
  AuditLogEntry,
  BikeRecord,
  ClientRecord,
  ManagerAccountRecord,
  ManagerBillingStatus,
  ManagerBillingSummary,
  ManagerPaymentRecord,
  OwnerSaasOverview,
  PaymentMethod,
  PaymentStatus,
  PricingSettings,
  SessionScope,
  UserAccount,
  UserPermissions,
  UserRole,
} from '../src/types.ts';
import { defaultPermissionsForRole, hashPassword, verifyPassword } from './security.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'pedalpoint.db');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA busy_timeout = 10000;');
try {
  db.exec('PRAGMA journal_mode = WAL;');
} catch {
  db.exec('PRAGMA journal_mode = DELETE;');
}
db.exec('PRAGMA synchronous = NORMAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    base_rate REAL NOT NULL DEFAULT 3.0,
    base_year INTEGER NOT NULL DEFAULT 2026,
    annual_increment REAL NOT NULL DEFAULT 0.5,
    adjustment_interval_years INTEGER NOT NULL DEFAULT 1,
    auto_adjust_enabled INTEGER NOT NULL DEFAULT 1,
    manual_override_rate REAL,
    max_capacity INTEGER NOT NULL DEFAULT 100,
    pending_alert_hours INTEGER NOT NULL DEFAULT 12,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS serial_counters (
    year INTEGER PRIMARY KEY,
    last_seq INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS clients (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS bikes (
    id TEXT PRIMARY KEY,
    serial_number TEXT UNIQUE NOT NULL,
    client_id TEXT,
    client_name TEXT NOT NULL,
    client_phone TEXT NOT NULL,
    bike_model TEXT NOT NULL,
    bike_color TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    photo_data TEXT,
    status TEXT NOT NULL DEFAULT 'Guardada',
    entry_date TEXT NOT NULL,
    entry_time TEXT NOT NULL,
    entry_iso TEXT NOT NULL,
    exit_date TEXT,
    exit_time TEXT,
    exit_iso TEXT,
    fee_charged REAL NOT NULL,
    payment_status TEXT NOT NULL DEFAULT 'Pago',
    created_by TEXT NOT NULL DEFAULT 'Operador',
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_bikes_serial ON bikes(serial_number);
  CREATE INDEX IF NOT EXISTS idx_bikes_entry_date ON bikes(entry_date);
  CREATE INDEX IF NOT EXISTS idx_bikes_status ON bikes(status);

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL,
    permissions_json TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    station_name TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    google_email TEXT NOT NULL DEFAULT '',
    totp_secret_enc TEXT,
    totp_enabled INTEGER NOT NULL DEFAULT 0,
    totp_verified_at TEXT,
    last_totp_step INTEGER
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    token_hash TEXT UNIQUE NOT NULL,
    user_id TEXT NOT NULL,
    scope TEXT NOT NULL,
    two_factor_verified INTEGER NOT NULL DEFAULT 0,
    ip TEXT NOT NULL DEFAULT '',
    user_agent TEXT NOT NULL DEFAULT '',
    expires_at TEXT NOT NULL,
    revoked_at TEXT,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);
  CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

  CREATE TABLE IF NOT EXISTS mfa_challenges (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    pending_secret_enc TEXT,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at TEXT NOT NULL,
    consumed_at TEXT,
    ip TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp TEXT NOT NULL,
    username TEXT NOT NULL,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT,
    details TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS managers (
    id TEXT PRIMARY KEY,
    station_name TEXT NOT NULL,
    address TEXT NOT NULL DEFAULT '',
    manager_name TEXT NOT NULL,
    whatsapp TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    plan TEXT NOT NULL DEFAULT 'Mensal',
    monthly_fee REAL NOT NULL DEFAULT 99.90,
    due_day INTEGER NOT NULL DEFAULT 10,
    next_due_date TEXT NOT NULL,
    is_blocked INTEGER NOT NULL DEFAULT 0,
    last_payment_date TEXT,
    last_reminder_at TEXT,
    notes TEXT NOT NULL DEFAULT '',
    operator_user_id TEXT,
    manager_user_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS manager_payments (
    id TEXT PRIMARY KEY,
    manager_id TEXT NOT NULL,
    reference_month TEXT NOT NULL,
    amount REAL NOT NULL,
    payment_method TEXT NOT NULL DEFAULT 'Pix',
    paid_at TEXT NOT NULL,
    paid_date TEXT NOT NULL,
    due_date_snapshot TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    recorded_by TEXT NOT NULL DEFAULT 'Dono',
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_manager_payments_mgr ON manager_payments(manager_id);
  CREATE INDEX IF NOT EXISTS idx_manager_payments_date ON manager_payments(paid_date);
`);

// Migrations seguras para bancos existentes (preserva 100% dos dados)
try { db.exec("ALTER TABLE users ADD COLUMN station_name TEXT NOT NULL DEFAULT ''"); } catch {}
try { db.exec("ALTER TABLE users ADD COLUMN address TEXT NOT NULL DEFAULT ''"); } catch {}
try { db.exec("ALTER TABLE users ADD COLUMN google_email TEXT NOT NULL DEFAULT ''"); } catch {}
try { db.exec("ALTER TABLE users ADD COLUMN totp_secret_enc TEXT"); } catch {}
try { db.exec("ALTER TABLE users ADD COLUMN totp_enabled INTEGER NOT NULL DEFAULT 0"); } catch {}
try { db.exec("ALTER TABLE users ADD COLUMN totp_verified_at TEXT"); } catch {}
try { db.exec("ALTER TABLE users ADD COLUMN last_totp_step INTEGER"); } catch {}
try { db.exec("ALTER TABLE users ADD COLUMN manager_id TEXT"); } catch {}
try { db.exec("ALTER TABLE users ADD COLUMN whatsapp TEXT NOT NULL DEFAULT ''"); } catch {}
try { db.exec("ALTER TABLE users ADD COLUMN email TEXT NOT NULL DEFAULT ''"); } catch {}
try { db.exec("ALTER TABLE bikes ADD COLUMN manager_id TEXT"); } catch {}
try { db.exec("ALTER TABLE bikes ADD COLUMN station_name TEXT NOT NULL DEFAULT ''"); } catch {}

export function getBrazilDateParts(date = new Date()): { dateStr: string; timeStr: string; year: number; iso: string } {
  const iso = date.toISOString();
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = fmt.formatToParts(date);
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  const hour = map.hour === '24' ? '00' : map.hour;
  const dateStr = `${map.year}-${map.month}-${map.day}`;
  const timeStr = `${hour}:${map.minute}:${map.second}`;
  return { dateStr, timeStr, year: Number(map.year), iso };
}

// Seed default settings if absent
const existingSettings = db.prepare('SELECT id FROM settings WHERE id = 1').get();
if (!existingSettings) {
  db.prepare(`
    INSERT INTO settings (
      id, base_rate, base_year, annual_increment, adjustment_interval_years,
      auto_adjust_enabled, manual_override_rate, max_capacity, pending_alert_hours, updated_at
    ) VALUES (1, 3.0, 2026, 0.5, 1, 1, NULL, 100, 12, ?)
  `).run(new Date().toISOString());
}

export function computePricing(row: Record<string, unknown>, referenceYear?: number): PricingSettings {
  const year = referenceYear ?? getBrazilDateParts().year;
  const baseRate = Number(row.base_rate ?? 3.0);
  const baseYear = Number(row.base_year ?? 2026);
  const annualIncrement = Number(row.annual_increment ?? 0.5);
  const adjustmentIntervalYears = Math.max(1, Number(row.adjustment_interval_years ?? 1));
  const autoAdjustEnabled = Boolean(row.auto_adjust_enabled);
  const manualOverrideRate = row.manual_override_rate !== null && row.manual_override_rate !== undefined
    ? Number(row.manual_override_rate)
    : null;
  const maxCapacity = Math.max(1, Number(row.max_capacity ?? 100));
  const pendingAlertHours = Math.max(1, Number(row.pending_alert_hours ?? 12));

  const yearsElapsed = Math.max(0, year - baseYear);
  const steps = autoAdjustEnabled ? Math.floor(yearsElapsed / adjustmentIntervalYears) : 0;
  const autoCalculatedRate = Number((baseRate + steps * annualIncrement).toFixed(2));
  const currentRate = manualOverrideRate !== null ? Number(manualOverrideRate.toFixed(2)) : autoCalculatedRate;

  const nextSteps = steps + 1;
  const nextAdjustmentYear = baseYear + nextSteps * adjustmentIntervalYears;
  const nextAdjustmentRate = Number((baseRate + nextSteps * annualIncrement).toFixed(2));

  return {
    baseRate,
    baseYear,
    annualIncrement,
    adjustmentIntervalYears,
    autoAdjustEnabled,
    manualOverrideRate,
    maxCapacity,
    pendingAlertHours,
    currentRate,
    nextAdjustmentYear,
    nextAdjustmentRate,
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

export function getSettings(): PricingSettings {
  const row = db.prepare('SELECT * FROM settings WHERE id = 1').get() as Record<string, unknown>;
  return computePricing(row);
}

export function updateSettings(
  patch: Partial<{
    baseRate: number;
    baseYear: number;
    annualIncrement: number;
    adjustmentIntervalYears: number;
    autoAdjustEnabled: boolean;
    manualOverrideRate: number | null;
    maxCapacity: number;
    pendingAlertHours: number;
  }>,
  actorUsername: string,
): PricingSettings {
  const current = getSettings();
  const nextBaseRate = patch.baseRate !== undefined ? Math.max(0, Number(patch.baseRate)) : current.baseRate;
  const nextBaseYear = patch.baseYear !== undefined ? Math.max(2000, Math.round(Number(patch.baseYear))) : current.baseYear;
  const nextIncrement = patch.annualIncrement !== undefined ? Math.max(0, Number(patch.annualIncrement)) : current.annualIncrement;
  const nextInterval = patch.adjustmentIntervalYears !== undefined ? Math.max(1, Math.round(Number(patch.adjustmentIntervalYears))) : current.adjustmentIntervalYears;
  const nextAuto = patch.autoAdjustEnabled !== undefined ? (patch.autoAdjustEnabled ? 1 : 0) : (current.autoAdjustEnabled ? 1 : 0);
  const nextManual = patch.manualOverrideRate !== undefined
    ? (patch.manualOverrideRate === null ? null : Math.max(0, Number(patch.manualOverrideRate)))
    : current.manualOverrideRate;
  const nextCap = patch.maxCapacity !== undefined ? Math.max(1, Math.round(Number(patch.maxCapacity))) : current.maxCapacity;
  const nextAlertHours = patch.pendingAlertHours !== undefined ? Math.max(1, Math.round(Number(patch.pendingAlertHours))) : current.pendingAlertHours;
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE settings SET
      base_rate = ?,
      base_year = ?,
      annual_increment = ?,
      adjustment_interval_years = ?,
      auto_adjust_enabled = ?,
      manual_override_rate = ?,
      max_capacity = ?,
      pending_alert_hours = ?,
      updated_at = ?
    WHERE id = 1
  `).run(nextBaseRate, nextBaseYear, nextIncrement, nextInterval, nextAuto, nextManual, nextCap, nextAlertHours, now);

  logAudit(actorUsername, 'ALTERACAO_CONFIGURACAO', 'settings', '1', JSON.stringify(patch));
  return getSettings();
}

export function logAudit(
  username: string,
  action: string,
  entityType: string,
  entityId: string | null,
  details: string,
): void {
  db.prepare(`
    INSERT INTO audit_logs (timestamp, username, action, entity_type, entity_id, details)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(new Date().toISOString(), username, action, entityType, entityId, details);
}

export function getAuditLogs(limit = 150): AuditLogEntry[] {
  const rows = db.prepare(`
    SELECT id, timestamp, username, action, entity_type, entity_id, details
    FROM audit_logs
    ORDER BY id DESC
    LIMIT ?
  `).all(limit) as Record<string, unknown>[];

  return rows.map((r) => ({
    id: Number(r.id),
    timestamp: String(r.timestamp),
    username: String(r.username),
    action: String(r.action),
    entityType: String(r.entity_type),
    entityId: r.entity_id ? String(r.entity_id) : null,
    details: String(r.details),
  }));
}

function mapBikeRow(r: Record<string, unknown>): BikeRecord {
  return {
    id: String(r.id),
    serialNumber: String(r.serial_number),
    clientId: r.client_id ? String(r.client_id) : '',
    clientName: String(r.client_name),
    clientPhone: String(r.client_phone),
    bikeModel: String(r.bike_model),
    bikeColor: String(r.bike_color),
    notes: String(r.notes ?? ''),
    photoData: r.photo_data ? String(r.photo_data) : null,
    status: r.status === 'Retirada' ? 'Retirada' : 'Guardada',
    entryDate: String(r.entry_date),
    entryTime: String(r.entry_time),
    entryIso: String(r.entry_iso),
    exitDate: r.exit_date ? String(r.exit_date) : null,
    exitTime: r.exit_time ? String(r.exit_time) : null,
    exitIso: r.exit_iso ? String(r.exit_iso) : null,
    feeCharged: Number(r.fee_charged),
    paymentStatus: r.payment_status === 'Pendente' ? 'Pendente' : 'Pago',
    createdBy: String(r.created_by ?? 'Operador'),
    managerId: r.manager_id ? String(r.manager_id) : null,
    stationName: String(r.station_name ?? ''),
    updatedAt: String(r.updated_at),
  };
}

export function listBikes(managerId?: string | null): BikeRecord[] {
  const rows = managerId
    ? (db.prepare('SELECT * FROM bikes WHERE manager_id = ? ORDER BY entry_iso DESC').all(managerId) as Record<string, unknown>[])
    : (db.prepare('SELECT * FROM bikes ORDER BY entry_iso DESC').all() as Record<string, unknown>[]);
  return rows.map(mapBikeRow);
}

export function getBikeByIdOrSerial(idOrSerial: string): BikeRecord | null {
  const row = db
    .prepare('SELECT * FROM bikes WHERE id = ? OR serial_number = ? LIMIT 1')
    .get(idOrSerial, idOrSerial) as Record<string, unknown> | undefined;
  return row ? mapBikeRow(row) : null;
}

export function generateNextSerialNumber(year: number): string {
  db.prepare('INSERT OR IGNORE INTO serial_counters (year, last_seq) VALUES (?, 0)').run(year);
  const counter = db.prepare('SELECT last_seq FROM serial_counters WHERE year = ?').get(year) as { last_seq: number };
  let nextSeq = Number(counter.last_seq) + 1;

  // Ensure uniqueness even if restored backup had higher serials
  while (true) {
    const candidate = `PP-${year}-${String(nextSeq).padStart(6, '0')}`;
    const clash = db.prepare('SELECT id FROM bikes WHERE serial_number = ?').get(candidate);
    if (!clash) {
      db.prepare('UPDATE serial_counters SET last_seq = ? WHERE year = ?').run(nextSeq, year);
      return candidate;
    }
    nextSeq += 1;
  }
}

export interface CreateBikeInput {
  id?: string;
  clientName?: string;
  clientPhone?: string;
  bikeModel?: string;
  bikeColor?: string;
  notes?: string;
  photoData?: string | null;
  paymentStatus?: PaymentStatus;
  entryIso?: string;
  createdBy?: string;
  managerId?: string | null;
  stationName?: string;
}

export function createBikeEntry(input: CreateBikeInput): BikeRecord {
  const id = input.id && !input.id.startsWith('offline-') ? input.id : crypto.randomUUID();
  const entryDateObj = input.entryIso ? new Date(input.entryIso) : new Date();
  const validDate = Number.isNaN(entryDateObj.getTime()) ? new Date() : entryDateObj;
  const { dateStr, timeStr, year, iso } = getBrazilDateParts(validDate);
  const settings = getSettings();
  const nowIso = new Date().toISOString();

  const rawClientName = (input.clientName || '').trim();
  const rawClientPhone = (input.clientPhone || '').trim();
  const clientName = rawClientName || 'Não informado';
  const clientPhone = rawClientPhone || 'Não informado';
  const bikeModel = (input.bikeModel || '').trim() || 'Não informado';
  const bikeColor = (input.bikeColor || '').trim() || 'Não informada';
  const hasClientIdentity =
    (rawClientName !== '' && rawClientName !== 'Não informado') ||
    (rawClientPhone !== '' && rawClientPhone !== 'Não informado');

  db.exec('BEGIN IMMEDIATE;');
  try {
    const serialNumber = generateNextSerialNumber(year);

    let clientId: string | null = null;
    if (hasClientIdentity) {
      // Upsert client only when the operator actually provides customer identification
      const existingClient = db
        .prepare('SELECT id FROM clients WHERE phone = ? AND lower(name) = lower(?) LIMIT 1')
        .get(clientPhone, clientName) as { id: string } | undefined;

      if (existingClient) {
        clientId = existingClient.id;
        db.prepare('UPDATE clients SET updated_at = ? WHERE id = ?').run(nowIso, clientId);
      } else {
        clientId = crypto.randomUUID();
        db.prepare('INSERT INTO clients (id, name, phone, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').run(
          clientId,
          clientName,
          clientPhone,
          nowIso,
          nowIso,
        );
      }
    }

    const paymentStatus: PaymentStatus = input.paymentStatus === 'Pendente' ? 'Pendente' : 'Pago';
    const createdBy = (input.createdBy || 'Operador').trim();
    const managerId = input.managerId ? String(input.managerId) : null;
    const stationName = (input.stationName || '').trim();

    db.prepare(`
      INSERT INTO bikes (
        id, serial_number, client_id, client_name, client_phone,
        bike_model, bike_color, notes, photo_data, status,
        entry_date, entry_time, entry_iso, exit_date, exit_time, exit_iso,
        fee_charged, payment_status, created_by, manager_id, station_name, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Guardada', ?, ?, ?, NULL, NULL, NULL, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      serialNumber,
      clientId,
      clientName,
      clientPhone,
      bikeModel,
      bikeColor,
      (input.notes || '').trim(),
      input.photoData || null,
      dateStr,
      timeStr,
      iso,
      settings.currentRate,
      paymentStatus,
      createdBy,
      managerId,
      stationName,
      nowIso,
    );

    logAudit(
      createdBy,
      'ENTRADA_BICICLETA',
      'bike',
      id,
      `Série ${serialNumber} · Cliente: ${clientName} · Valor: R$ ${settings.currentRate.toFixed(2)}`,
    );

    db.exec('COMMIT;');
    const created = getBikeByIdOrSerial(id);
    if (!created) throw new Error('Falha ao recuperar registro criado.');
    return created;
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export function checkoutBike(idOrSerial: string, actor = 'Operador', markPaid = true): BikeRecord | null {
  const existing = getBikeByIdOrSerial(idOrSerial);
  if (!existing) return null;

  const { dateStr, timeStr, iso } = getBrazilDateParts(new Date());
  const nowIso = new Date().toISOString();
  const nextPaymentStatus: PaymentStatus = markPaid ? 'Pago' : existing.paymentStatus;

  db.prepare(`
    UPDATE bikes
    SET status = 'Retirada',
        exit_date = COALESCE(exit_date, ?),
        exit_time = COALESCE(exit_time, ?),
        exit_iso = COALESCE(exit_iso, ?),
        payment_status = ?,
        updated_at = ?
    WHERE id = ?
  `).run(dateStr, timeStr, iso, nextPaymentStatus, nowIso, existing.id);

  logAudit(
    actor,
    'SAIDA_BICICLETA',
    'bike',
    existing.id,
    `Série ${existing.serialNumber} · Retirada registrada (${dateStr} ${timeStr})`,
  );

  return getBikeByIdOrSerial(existing.id);
}

export function updateBikeAdmin(
  id: string,
  patch: Partial<{
    clientName: string;
    clientPhone: string;
    bikeModel: string;
    bikeColor: string;
    notes: string;
    status: 'Guardada' | 'Retirada';
    feeCharged: number;
    paymentStatus: PaymentStatus;
  }>,
  actorUsername: string,
): BikeRecord | null {
  const existing = getBikeByIdOrSerial(id);
  if (!existing) return null;

  const nowIso = new Date().toISOString();
  const nextStatus = patch.status === 'Retirada' || patch.status === 'Guardada' ? patch.status : existing.status;
  let exitDate = existing.exitDate;
  let exitTime = existing.exitTime;
  let exitIso = existing.exitIso;

  if (nextStatus === 'Retirada' && !exitIso) {
    const parts = getBrazilDateParts(new Date());
    exitDate = parts.dateStr;
    exitTime = parts.timeStr;
    exitIso = parts.iso;
  } else if (nextStatus === 'Guardada') {
    exitDate = null;
    exitTime = null;
    exitIso = null;
  }

  db.prepare(`
    UPDATE bikes SET
      client_name = ?,
      client_phone = ?,
      bike_model = ?,
      bike_color = ?,
      notes = ?,
      status = ?,
      exit_date = ?,
      exit_time = ?,
      exit_iso = ?,
      fee_charged = ?,
      payment_status = ?,
      updated_at = ?
    WHERE id = ?
  `).run(
    patch.clientName !== undefined ? patch.clientName.trim() : existing.clientName,
    patch.clientPhone !== undefined ? patch.clientPhone.trim() : existing.clientPhone,
    patch.bikeModel !== undefined ? patch.bikeModel.trim() : existing.bikeModel,
    patch.bikeColor !== undefined ? patch.bikeColor.trim() : existing.bikeColor,
    patch.notes !== undefined ? patch.notes.trim() : existing.notes,
    nextStatus,
    exitDate,
    exitTime,
    exitIso,
    patch.feeCharged !== undefined ? Math.max(0, Number(patch.feeCharged)) : existing.feeCharged,
    patch.paymentStatus !== undefined ? patch.paymentStatus : existing.paymentStatus,
    nowIso,
    existing.id,
  );

  logAudit(actorUsername, 'EDICAO_REGISTRO', 'bike', existing.id, `Série ${existing.serialNumber} atualizada pelo administrador`);
  return getBikeByIdOrSerial(existing.id);
}

export function deleteBikeAdmin(id: string, actorUsername: string): boolean {
  const existing = getBikeByIdOrSerial(id);
  if (!existing) return false;
  db.prepare('DELETE FROM bikes WHERE id = ?').run(id);
  logAudit(actorUsername, 'EXCLUSAO_REGISTRO', 'bike', id, `Registro excluído manualmente: ${existing.serialNumber} (${existing.clientName})`);
  return true;
}

export function deleteAllBikesAdmin(actorUsername: string): number {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const row = db.prepare('SELECT COUNT(*) as total FROM bikes').get() as { total: number };
    const total = Number(row.total);
    db.prepare('DELETE FROM bikes').run();
    db.prepare('DELETE FROM serial_counters').run();
    logAudit(
      actorUsername,
      'EXCLUSAO_TOTAL_REGISTROS',
      'bike',
      null,
      `Todos os registros excluídos e código de série zerado pelo administrador (${total} registro(s))`,
    );
    db.exec('COMMIT;');
    return total;
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export function getAdminStats(managerId?: string | null): AdminStats {
  const settings = getSettings();
  const bikes = listBikes(managerId);
  const { dateStr } = getBrazilDateParts(new Date());
  const currentMonth = dateStr.slice(0, 7); // YYYY-MM
  const currentYear = dateStr.slice(0, 4); // YYYY

  let totalParked = 0;
  let totalExited = 0;
  let pendingPaymentsCount = 0;
  let pendingPaymentsAmount = 0;
  let dailyRevenue = 0;
  let monthlyRevenue = 0;
  let annualRevenue = 0;

  const hourlyMap = new Map<string, { entries: number; exits: number }>();
  for (let h = 6; h <= 22; h++) {
    const label = `${String(h).padStart(2, '0')}h`;
    hourlyMap.set(label, { entries: 0, exits: 0 });
  }

  const dailyMap = new Map<string, { revenue: number; count: number }>();

  for (const b of bikes) {
    if (b.status === 'Guardada') totalParked++;
    else totalExited++;

    if (b.paymentStatus === 'Pendente') {
      pendingPaymentsCount++;
      pendingPaymentsAmount += b.feeCharged;
    }

    if (b.entryDate === dateStr) {
      dailyRevenue += b.feeCharged;
    }
    if (b.entryDate.startsWith(currentMonth)) {
      monthlyRevenue += b.feeCharged;
    }
    if (b.entryDate.startsWith(currentYear)) {
      annualRevenue += b.feeCharged;
    }

    if (b.entryDate === dateStr) {
      const hourNum = Number(b.entryTime.slice(0, 2));
      const key = `${String(Math.min(22, Math.max(6, hourNum))).padStart(2, '0')}h`;
      const bucket = hourlyMap.get(key);
      if (bucket) bucket.entries += 1;
    }
    if (b.exitDate === dateStr && b.exitTime) {
      const hourNum = Number(b.exitTime.slice(0, 2));
      const key = `${String(Math.min(22, Math.max(6, hourNum))).padStart(2, '0')}h`;
      const bucket = hourlyMap.get(key);
      if (bucket) bucket.exits += 1;
    }

    const prevDaily = dailyMap.get(b.entryDate) || { revenue: 0, count: 0 };
    prevDaily.revenue += b.feeCharged;
    prevDaily.count += 1;
    dailyMap.set(b.entryDate, prevDaily);
  }

  const hourlyOccupancy = Array.from(hourlyMap.entries()).map(([hour, counts]) => ({
    hour,
    entries: counts.entries,
    exits: counts.exits,
  }));

  const dailyRevenueSeries = Array.from(dailyMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-14)
    .map(([date, v]) => ({
      date,
      revenue: Number(v.revenue.toFixed(2)),
      count: v.count,
    }));

  return {
    totalParked,
    totalExited,
    totalAllTime: bikes.length,
    maxCapacity: settings.maxCapacity,
    occupancyRate: Math.min(100, Math.round((totalParked / settings.maxCapacity) * 100)),
    pendingPaymentsCount,
    pendingPaymentsAmount: Number(pendingPaymentsAmount.toFixed(2)),
    dailyRevenue: Number(dailyRevenue.toFixed(2)),
    monthlyRevenue: Number(monthlyRevenue.toFixed(2)),
    annualRevenue: Number(annualRevenue.toFixed(2)),
    hourlyOccupancy,
    dailyRevenueSeries,
  };
}

// --- User Accounts & Auth Helpers ---
function mapUserRow(r: Record<string, unknown>): UserAccount {
  let permissions: UserPermissions;
  try {
    permissions = JSON.parse(String(r.permissions_json)) as UserPermissions;
  } catch {
    permissions = defaultPermissionsForRole((r.role as UserRole) || 'operador');
  }
  return {
    id: String(r.id),
    username: String(r.username),
    fullName: String(r.full_name),
    role: (r.role as UserRole) || 'operador',
    permissions,
    active: Boolean(r.active),
    createdAt: String(r.created_at),
    managerId: r.manager_id ? String(r.manager_id) : null,
    stationName: String(r.station_name ?? ''),
    address: String(r.address ?? ''),
    whatsapp: r.whatsapp ? String(r.whatsapp) : undefined,
    email: r.email ? String(r.email) : undefined,
    googleEmail: r.google_email ? String(r.google_email) : undefined,
    totpEnabled: Boolean(r.totp_enabled),
    totpVerifiedAt: r.totp_verified_at ? String(r.totp_verified_at) : null,
  };
}

export interface UserSecurityRecord {
  user: UserAccount;
  passwordHash: string;
  totpSecretEnc: string | null;
  totpEnabled: boolean;
  lastTotpStep: number | null;
}

function mapUserSecurityRow(row: Record<string, unknown>): UserSecurityRecord {
  return {
    user: mapUserRow(row),
    passwordHash: String(row.password_hash),
    totpSecretEnc: row.totp_secret_enc ? String(row.totp_secret_enc) : null,
    totpEnabled: Boolean(row.totp_enabled),
    lastTotpStep:
      row.last_totp_step !== null && row.last_totp_step !== undefined
        ? Number(row.last_totp_step)
        : null,
  };
}

export function countAdminUsers(): number {
  const row = db.prepare("SELECT COUNT(*) as total FROM users WHERE role = 'admin'").get() as { total: number };
  return Number(row.total);
}

export function getUserWithHashByUsername(username: string): { user: UserAccount; passwordHash: string } | null {
  const row = db
    .prepare('SELECT * FROM users WHERE lower(username) = lower(?) LIMIT 1')
    .get(username.trim()) as Record<string, unknown> | undefined;
  if (!row) return null;
  return { user: mapUserRow(row), passwordHash: String(row.password_hash) };
}

export function getUserSecurityByUsername(username: string): UserSecurityRecord | null {
  const row = db
    .prepare('SELECT * FROM users WHERE lower(username) = lower(?) LIMIT 1')
    .get(username.trim()) as Record<string, unknown> | undefined;
  if (!row) return null;
  return mapUserSecurityRow(row);
}

export function getUserSecurityById(id: string): UserSecurityRecord | null {
  const row = db
    .prepare('SELECT * FROM users WHERE id = ? LIMIT 1')
    .get(id) as Record<string, unknown> | undefined;
  if (!row) return null;
  return mapUserSecurityRow(row);
}

export function getUserByGoogleEmail(googleEmail: string): UserAccount | null {
  const clean = googleEmail.trim().toLowerCase();
  const row = db
    .prepare("SELECT * FROM users WHERE lower(google_email) = ? AND role = 'admin' AND active = 1 ORDER BY created_at ASC LIMIT 1")
    .get(clean) as Record<string, unknown> | undefined;
  if (!row) return null;
  return mapUserRow(row);
}

export function enableUserTotp(userId: string, totpSecretEnc: string, timeStep?: number): void {
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE users
    SET totp_secret_enc = ?, totp_enabled = 1, totp_verified_at = ?, last_totp_step = ?
    WHERE id = ?
  `).run(totpSecretEnc, now, timeStep ?? null, userId);
}

export function enableUserGoogleAuth(userId: string, googleEmail: string): void {
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE users
    SET google_email = ?, totp_enabled = 1, totp_verified_at = ?
    WHERE id = ?
  `).run(googleEmail.trim().toLowerCase(), now, userId);
}

export function updateLastTotpStep(userId: string, timeStep: number): void {
  db.prepare('UPDATE users SET last_totp_step = ? WHERE id = ?').run(timeStep, userId);
}

export function disableUserTotp(userId: string): void {
  db.prepare(`
    UPDATE users
    SET totp_secret_enc = NULL, totp_enabled = 0, totp_verified_at = NULL, last_totp_step = NULL
    WHERE id = ?
  `).run(userId);
}

export function listUsers(): UserAccount[] {
  const rows = db.prepare('SELECT * FROM users ORDER BY created_at ASC').all() as Record<string, unknown>[];
  return rows.map(mapUserRow);
}

export function createUser(
  data: {
    username: string;
    fullName: string;
    password: string;
    role: UserRole;
    permissions?: UserPermissions;
    managerId?: string | null;
    stationName?: string;
    address?: string;
    whatsapp?: string;
    email?: string;
    googleEmail?: string;
  },
  actorUsername: string,
): UserAccount {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const perms = data.permissions || defaultPermissionsForRole(data.role);
  const hash = hashPassword(data.password);
  const managerId = data.managerId ? String(data.managerId) : null;
  const stationName = (data.stationName || '').trim();
  const address = (data.address || '').trim();
  const whatsapp = (data.whatsapp || '').trim();
  const email = (data.email || '').trim().toLowerCase();
  const googleEmail = (data.googleEmail || '').trim().toLowerCase();

  db.prepare(`
    INSERT INTO users (id, username, full_name, password_hash, role, permissions_json, active, created_at, manager_id, station_name, address, whatsapp, email, google_email)
    VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, data.username.trim(), data.fullName.trim(), hash, data.role, JSON.stringify(perms), now, managerId, stationName, address, whatsapp, email, googleEmail);

  logAudit(actorUsername, 'CRIACAO_USUARIO', 'user', id, `Usuário ${data.username.trim()} (${data.role}) criado`);
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown>;
  return mapUserRow(row);
}

export function updateUser(
  id: string,
  patch: Partial<{
    username: string;
    fullName: string;
    password: string;
    role: UserRole;
    permissions: UserPermissions;
    active: boolean;
    managerId: string | null;
    stationName: string;
    address: string;
    whatsapp: string;
    email: string;
    googleEmail: string;
  }>,
  actorUsername: string,
): UserAccount | null {
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!row) return null;
  const existing = mapUserRow(row);

  const nextUsername = patch.username !== undefined && patch.username.trim().length >= 3 ? patch.username.trim().toLowerCase() : existing.username;
  const nextFullName = patch.fullName !== undefined ? patch.fullName.trim() : existing.fullName;
  const nextRole = patch.role !== undefined ? patch.role : existing.role;
  const nextPerms = patch.permissions !== undefined ? patch.permissions : existing.permissions;
  const nextActive = patch.active !== undefined ? (patch.active ? 1 : 0) : (existing.active ? 1 : 0);
  const nextHash = patch.password && patch.password.trim().length >= 4
    ? hashPassword(patch.password.trim())
    : String(row.password_hash);
  const nextManagerId = patch.managerId !== undefined ? patch.managerId : (existing.managerId ?? null);
  const nextStationName = patch.stationName !== undefined ? patch.stationName.trim() : (existing.stationName ?? '');
  const nextAddress = patch.address !== undefined ? patch.address.trim() : (existing.address ?? '');
  const nextWhatsapp = patch.whatsapp !== undefined ? patch.whatsapp.trim() : (existing.whatsapp ?? '');
  const nextEmail = patch.email !== undefined ? patch.email.trim().toLowerCase() : (existing.email ?? '');
  const nextGoogleEmail = patch.googleEmail !== undefined ? patch.googleEmail.trim().toLowerCase() : (existing.googleEmail ?? '');

  db.prepare(`
    UPDATE users SET username = ?, full_name = ?, role = ?, permissions_json = ?, active = ?, password_hash = ?, manager_id = ?, station_name = ?, address = ?, whatsapp = ?, email = ?, google_email = ?
    WHERE id = ?
  `).run(nextUsername, nextFullName, nextRole, JSON.stringify(nextPerms), nextActive, nextHash, nextManagerId, nextStationName, nextAddress, nextWhatsapp, nextEmail, nextGoogleEmail, id);

  // Se desativado, alterou papel ou alterou senha, revoga sessões existentes deste usuário
  if (!nextActive || nextRole !== existing.role || (patch.password && patch.password.trim().length >= 4)) {
    revokeAllUserSessions(id);
  }

  logAudit(actorUsername, 'ATUALIZACAO_USUARIO', 'user', id, `Permissões/dados de ${nextUsername} atualizados`);
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown>;
  return mapUserRow(updated);
}

export function syncExclusiveOwnerAccount(
  exclusiveUsername: string,
  exclusivePassword: string,
  googleEmail: string,
): UserSecurityRecord {
  const cleanUser = exclusiveUsername.trim().toLowerCase();
  const cleanEmail = googleEmail.trim().toLowerCase();
  const perms = defaultPermissionsForRole('admin');
  const existingExclusive = getUserSecurityByUsername(cleanUser);

  if (existingExclusive) {
    const needsReactivate = !existingExclusive.user.active || existingExclusive.user.role !== 'admin';
    const needsGoogle = existingExclusive.user.googleEmail !== cleanEmail;
    const passwordMatches = verifyPassword(exclusivePassword, existingExclusive.passwordHash);

    if (needsReactivate || needsGoogle || !passwordMatches) {
      const nextHash = passwordMatches ? existingExclusive.passwordHash : hashPassword(exclusivePassword);
      db.prepare(`
        UPDATE users
        SET active = 1, role = 'admin', permissions_json = ?, password_hash = ?, google_email = ?
        WHERE id = ?
      `).run(JSON.stringify(perms), nextHash, cleanEmail, existingExclusive.user.id);
    }
    return getUserSecurityById(existingExclusive.user.id)!;
  }

  // Migra a conta administrativa raiz legada ('admin' ou sem bicicletário) preservando ID e histórico
  const legacyAdmin =
    getUserSecurityByUsername('admin') ||
    (() => {
      const row = db
        .prepare("SELECT * FROM users WHERE role = 'admin' ORDER BY created_at ASC LIMIT 1")
        .get() as Record<string, unknown> | undefined;
      return row ? mapUserSecurityRow(row) : null;
    })();

  if (legacyAdmin && (legacyAdmin.user.username.toLowerCase() === 'admin' || !legacyAdmin.user.stationName)) {
    const nextHash = hashPassword(exclusivePassword);
    db.prepare(`
      UPDATE users
      SET username = ?, full_name = ?, password_hash = ?, role = 'admin', permissions_json = ?, active = 1, google_email = ?
      WHERE id = ?
    `).run(
      cleanUser,
      legacyAdmin.user.fullName || 'Proprietário PedalPoint',
      nextHash,
      JSON.stringify(perms),
      cleanEmail,
      legacyAdmin.user.id,
    );
    logAudit(
      'sistema',
      'ATUALIZACAO_PROPRIETARIO_EXCLUSIVO',
      'user',
      legacyAdmin.user.id,
      `Login exclusivo do proprietário configurado para ${cleanUser}`,
    );
    return getUserSecurityById(legacyAdmin.user.id)!;
  }

  const created = createUser(
    {
      username: cleanUser,
      fullName: 'Proprietário PedalPoint',
      password: exclusivePassword,
      role: 'admin',
      permissions: perms,
      googleEmail: cleanEmail,
    },
    'sistema',
  );
  enableUserGoogleAuth(created.id, cleanEmail);
  return getUserSecurityById(created.id)!;
}

export function deleteUser(id: string, actorUsername: string): boolean {
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!row) return false;
  const user = mapUserRow(row);
  if (user.username.toLowerCase() === 'pedalpoint.oficia@gmail.com') {
    throw new Error('Não é possível excluir a conta exclusiva do proprietário.');
  }
  if (user.role === 'admin' && countAdminUsers() <= 1) {
    throw new Error('Não é possível remover o último administrador.');
  }
  revokeAllUserSessions(id);
  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  logAudit(actorUsername, 'EXCLUSAO_USUARIO', 'user', id, `Usuário ${user.username} removido`);
  return true;
}

// --- Backup & Restore ---
export function exportBackup(actorUsername: string): Record<string, unknown> {
  const settingsRow = db.prepare('SELECT * FROM settings WHERE id = 1').get();
  const counters = db.prepare('SELECT * FROM serial_counters').all();
  const clients = db.prepare('SELECT * FROM clients').all();
  const bikes = db.prepare('SELECT * FROM bikes').all();
  const users = db.prepare('SELECT * FROM users').all();
  const managers = db.prepare('SELECT * FROM managers').all();
  const managerPayments = db.prepare('SELECT * FROM manager_payments').all();
  const auditLogs = db.prepare('SELECT * FROM audit_logs').all();

  logAudit(actorUsername, 'EXPORTACAO_BACKUP', 'system', null, 'Backup completo do banco de dados exportado');

  return {
    app: 'PedalPoint',
    version: '3.0',
    exportedAt: new Date().toISOString(),
    data: {
      settings: settingsRow,
      serial_counters: counters,
      clients,
      bikes,
      users,
      managers,
      manager_payments: managerPayments,
      audit_logs: auditLogs,
    },
  };
}

export function restoreBackup(payload: Record<string, unknown>, actorUsername: string): { restoredBikes: number } {
  const data = payload?.data as Record<string, unknown> | undefined;
  if (!data || !Array.isArray(data.bikes) || !data.settings) {
    throw new Error('Arquivo de backup inválido ou corrompido.');
  }

  db.exec('BEGIN IMMEDIATE;');
  try {
    const s = data.settings as Record<string, unknown>;
    db.prepare(`
      UPDATE settings SET
        base_rate = ?, base_year = ?, annual_increment = ?, adjustment_interval_years = ?,
        auto_adjust_enabled = ?, manual_override_rate = ?, max_capacity = ?, pending_alert_hours = ?, updated_at = ?
      WHERE id = 1
    `).run(
      Number(s.base_rate ?? 3.0),
      Number(s.base_year ?? 2026),
      Number(s.annual_increment ?? 0.5),
      Number(s.adjustment_interval_years ?? 1),
      Number(s.auto_adjust_enabled ?? 1),
      s.manual_override_rate !== null && s.manual_override_rate !== undefined ? Number(s.manual_override_rate) : null,
      Number(s.max_capacity ?? 100),
      Number(s.pending_alert_hours ?? 12),
      new Date().toISOString(),
    );

    if (Array.isArray(data.serial_counters)) {
      db.prepare('DELETE FROM serial_counters').run();
      const insCounter = db.prepare('INSERT INTO serial_counters (year, last_seq) VALUES (?, ?)');
      for (const c of data.serial_counters as Record<string, unknown>[]) {
        insCounter.run(Number(c.year), Number(c.last_seq));
      }
    }

    if (Array.isArray(data.clients)) {
      db.prepare('DELETE FROM clients').run();
      const insClient = db.prepare('INSERT INTO clients (id, name, phone, created_at, updated_at) VALUES (?, ?, ?, ?, ?)');
      for (const cl of data.clients as Record<string, unknown>[]) {
        insClient.run(String(cl.id), String(cl.name), String(cl.phone), String(cl.created_at), String(cl.updated_at));
      }
    }

    db.prepare('DELETE FROM bikes').run();
    const insBike = db.prepare(`
      INSERT INTO bikes (
        id, serial_number, client_id, client_name, client_phone,
        bike_model, bike_color, notes, photo_data, status,
        entry_date, entry_time, entry_iso, exit_date, exit_time, exit_iso,
        fee_charged, payment_status, created_by, manager_id, station_name, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const b of data.bikes as Record<string, unknown>[]) {
      insBike.run(
        String(b.id),
        String(b.serial_number),
        b.client_id ? String(b.client_id) : null,
        String(b.client_name),
        String(b.client_phone),
        String(b.bike_model),
        String(b.bike_color),
        String(b.notes ?? ''),
        b.photo_data ? String(b.photo_data) : null,
        String(b.status),
        String(b.entry_date),
        String(b.entry_time),
        String(b.entry_iso),
        b.exit_date ? String(b.exit_date) : null,
        b.exit_time ? String(b.exit_time) : null,
        b.exit_iso ? String(b.exit_iso) : null,
        Number(b.fee_charged),
        String(b.payment_status ?? 'Pago'),
        String(b.created_by ?? 'Backup'),
        b.manager_id ? String(b.manager_id) : null,
        String(b.station_name ?? ''),
        String(b.updated_at ?? new Date().toISOString()),
      );
    }

    if (Array.isArray(data.users) && data.users.length > 0) {
      db.prepare('DELETE FROM users').run();
      const insUser = db.prepare(`
        INSERT INTO users (
          id, username, full_name, password_hash, role, permissions_json, active, created_at,
          manager_id, station_name, address, whatsapp, email, google_email, totp_secret_enc, totp_enabled, totp_verified_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const u of data.users as Record<string, unknown>[]) {
        insUser.run(
          String(u.id),
          String(u.username),
          String(u.full_name),
          String(u.password_hash),
          String(u.role),
          String(u.permissions_json),
          Number(u.active ?? 1),
          String(u.created_at),
          u.manager_id ? String(u.manager_id) : null,
          String(u.station_name ?? ''),
          String(u.address ?? ''),
          String(u.whatsapp ?? ''),
          String(u.email ?? ''),
          String(u.google_email ?? ''),
          u.totp_secret_enc ? String(u.totp_secret_enc) : null,
          Number(u.totp_enabled ?? 0),
          u.totp_verified_at ? String(u.totp_verified_at) : null,
        );
      }
    }

    if (Array.isArray(data.managers)) {
      db.prepare('DELETE FROM managers').run();
      const insMgr = db.prepare(`
        INSERT INTO managers (
          id, station_name, address, manager_name, whatsapp, email, plan, monthly_fee,
          due_day, next_due_date, is_blocked, last_payment_date, last_reminder_at, notes,
          operator_user_id, manager_user_id, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const m of data.managers as Record<string, unknown>[]) {
        insMgr.run(
          String(m.id),
          String(m.station_name),
          String(m.address ?? ''),
          String(m.manager_name),
          String(m.whatsapp ?? ''),
          String(m.email ?? ''),
          String(m.plan ?? 'Mensal'),
          Number(m.monthly_fee ?? 99.9),
          Number(m.due_day ?? 10),
          String(m.next_due_date),
          Number(m.is_blocked ?? 0),
          m.last_payment_date ? String(m.last_payment_date) : null,
          m.last_reminder_at ? String(m.last_reminder_at) : null,
          String(m.notes ?? ''),
          m.operator_user_id ? String(m.operator_user_id) : null,
          m.manager_user_id ? String(m.manager_user_id) : null,
          String(m.created_at),
          String(m.updated_at ?? m.created_at),
        );
      }
    }

    if (Array.isArray(data.manager_payments)) {
      db.prepare('DELETE FROM manager_payments').run();
      const insPay = db.prepare(`
        INSERT INTO manager_payments (
          id, manager_id, reference_month, amount, payment_method, paid_at, paid_date,
          due_date_snapshot, notes, recorded_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const p of data.manager_payments as Record<string, unknown>[]) {
        insPay.run(
          String(p.id),
          String(p.manager_id),
          String(p.reference_month),
          Number(p.amount),
          String(p.payment_method ?? 'Pix'),
          String(p.paid_at),
          String(p.paid_date),
          String(p.due_date_snapshot),
          String(p.notes ?? ''),
          String(p.recorded_by ?? 'Dono'),
          String(p.created_at ?? p.paid_at),
        );
      }
    }

    logAudit(actorUsername, 'RESTAURACAO_BACKUP', 'system', null, `Restauração concluída (${data.bikes.length} registros)`);
    db.exec('COMMIT;');
    backfillManagersAndLinks();
    return { restoredBikes: data.bikes.length };
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export function listClients(): ClientRecord[] {
  const rows = db.prepare('SELECT * FROM clients ORDER BY updated_at DESC').all() as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    phone: String(r.phone),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));
}

// --- Sessões Seguras & Desafios MFA (2FA TOTP) ---
export interface SessionRecord {
  id: string;
  tokenHash: string;
  userId: string;
  scope: SessionScope;
  twoFactorVerified: boolean;
  ip: string;
  userAgent: string;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
}

export interface SessionWithUserRecord {
  session: SessionRecord;
  user: UserAccount;
}

export function createSessionRecord(data: {
  id: string;
  tokenHash: string;
  userId: string;
  scope: SessionScope;
  twoFactorVerified: boolean;
  ip: string;
  userAgent: string;
  expiresAt: string;
}): SessionRecord {
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO sessions (
      id, token_hash, user_id, scope, two_factor_verified, ip, user_agent, expires_at, revoked_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
  `).run(
    data.id,
    data.tokenHash,
    data.userId,
    data.scope,
    data.twoFactorVerified ? 1 : 0,
    data.ip.slice(0, 120),
    data.userAgent.slice(0, 300),
    data.expiresAt,
    now,
  );
  return {
    id: data.id,
    tokenHash: data.tokenHash,
    userId: data.userId,
    scope: data.scope,
    twoFactorVerified: data.twoFactorVerified,
    ip: data.ip,
    userAgent: data.userAgent,
    expiresAt: data.expiresAt,
    revokedAt: null,
    createdAt: now,
  };
}

export function getSessionWithUserByTokenHash(tokenHash: string): SessionWithUserRecord | null {
  const row = db.prepare(`
    SELECT
      s.id as s_id,
      s.token_hash as s_token_hash,
      s.user_id as s_user_id,
      s.scope as s_scope,
      s.two_factor_verified as s_two_factor_verified,
      s.ip as s_ip,
      s.user_agent as s_user_agent,
      s.expires_at as s_expires_at,
      s.revoked_at as s_revoked_at,
      s.created_at as s_created_at,
      u.*
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ?
    LIMIT 1
  `).get(tokenHash) as Record<string, unknown> | undefined;

  if (!row) return null;

  return {
    session: {
      id: String(row.s_id),
      tokenHash: String(row.s_token_hash),
      userId: String(row.s_user_id),
      scope: (row.s_scope as SessionScope) || 'operator',
      twoFactorVerified: Boolean(row.s_two_factor_verified),
      ip: String(row.s_ip ?? ''),
      userAgent: String(row.s_user_agent ?? ''),
      expiresAt: String(row.s_expires_at),
      revokedAt: row.s_revoked_at ? String(row.s_revoked_at) : null,
      createdAt: String(row.s_created_at),
    },
    user: mapUserRow(row),
  };
}

export function revokeSessionByTokenHash(tokenHash: string): void {
  const now = new Date().toISOString();
  db.prepare('UPDATE sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL').run(now, tokenHash);
}

export function revokeSessionById(sessionId: string): boolean {
  const now = new Date().toISOString();
  const info = db.prepare('UPDATE sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL').run(now, sessionId);
  return Number(info.changes ?? 0) > 0;
}

export function revokeAllUserSessions(userId: string, scope?: SessionScope): void {
  const now = new Date().toISOString();
  if (scope) {
    db.prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND scope = ? AND revoked_at IS NULL').run(now, userId, scope);
  } else {
    db.prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL').run(now, userId);
  }
}

export function listActiveSessions(currentSessionId?: string): ActiveSessionInfo[] {
  const now = new Date().toISOString();
  const rows = db.prepare(`
    SELECT
      s.id, s.user_id, s.scope, s.two_factor_verified, s.ip, s.user_agent, s.created_at, s.expires_at,
      u.username, u.full_name, u.role
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.revoked_at IS NULL AND s.expires_at > ?
    ORDER BY s.created_at DESC
    LIMIT 100
  `).all(now) as Record<string, unknown>[];

  return rows.map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    username: String(r.username),
    fullName: String(r.full_name),
    role: (r.role as UserRole) || 'operador',
    scope: (r.scope as SessionScope) || 'operator',
    twoFactorVerified: Boolean(r.two_factor_verified),
    ip: String(r.ip ?? ''),
    userAgent: String(r.user_agent ?? ''),
    createdAt: String(r.created_at),
    expiresAt: String(r.expires_at),
    isCurrent: currentSessionId ? String(r.id) === currentSessionId : false,
  }));
}

export interface MfaChallengeRecord {
  id: string;
  userId: string;
  pendingSecretEnc: string | null;
  attempts: number;
  expiresAt: string;
  consumedAt: string | null;
  ip: string;
  createdAt: string;
}

export function createMfaChallenge(data: {
  userId: string;
  pendingSecretEnc?: string | null;
  ip: string;
  ttlMs?: number;
}): MfaChallengeRecord {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + (data.ttlMs ?? 5 * 60 * 1000)).toISOString();

  db.prepare(`
    INSERT INTO mfa_challenges (id, user_id, pending_secret_enc, attempts, expires_at, consumed_at, ip, created_at)
    VALUES (?, ?, ?, 0, ?, NULL, ?, ?)
  `).run(id, data.userId, data.pendingSecretEnc ?? null, expiresAt, data.ip.slice(0, 120), now);

  return {
    id,
    userId: data.userId,
    pendingSecretEnc: data.pendingSecretEnc ?? null,
    attempts: 0,
    expiresAt,
    consumedAt: null,
    ip: data.ip,
    createdAt: now,
  };
}

export function getMfaChallenge(id: string): MfaChallengeRecord | null {
  const r = db.prepare('SELECT * FROM mfa_challenges WHERE id = ? LIMIT 1').get(id) as Record<string, unknown> | undefined;
  if (!r) return null;
  return {
    id: String(r.id),
    userId: String(r.user_id),
    pendingSecretEnc: r.pending_secret_enc ? String(r.pending_secret_enc) : null,
    attempts: Number(r.attempts ?? 0),
    expiresAt: String(r.expires_at),
    consumedAt: r.consumed_at ? String(r.consumed_at) : null,
    ip: String(r.ip ?? ''),
    createdAt: String(r.created_at),
  };
}

export function incrementMfaChallengeAttempts(id: string): number {
  db.prepare('UPDATE mfa_challenges SET attempts = attempts + 1 WHERE id = ?').run(id);
  const r = db.prepare('SELECT attempts FROM mfa_challenges WHERE id = ?').get(id) as { attempts: number } | undefined;
  return Number(r?.attempts ?? 0);
}

export function consumeMfaChallenge(id: string): void {
  const now = new Date().toISOString();
  db.prepare('UPDATE mfa_challenges SET consumed_at = ? WHERE id = ? AND consumed_at IS NULL').run(now, id);
}

export function cleanupExpiredAuthRecords(): void {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  db.prepare('DELETE FROM mfa_challenges WHERE expires_at < ?').run(cutoff);
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(cutoff);
}

// ─── Gestão SaaS de Bicicletários / Gestores & Mensalidades ──────────────────
function parseYmdUtc(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return Date.now();
  return Date.UTC(y, m - 1, d);
}

function formatUtcDateYmd(ts: number): string {
  const dt = new Date(ts);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function diffDaysYmd(targetYmd: string, baseYmd: string): number {
  return Math.round((parseYmdUtc(targetYmd) - parseYmdUtc(baseYmd)) / (1000 * 60 * 60 * 24));
}

function clampDayInMonth(year: number, month1To12: number, dueDay: number): string {
  const safeDay = Math.min(31, Math.max(1, Math.round(dueDay || 10)));
  const lastDay = new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
  const actualDay = Math.min(safeDay, lastDay);
  return `${year}-${String(month1To12).padStart(2, '0')}-${String(actualDay).padStart(2, '0')}`;
}

export function computeInitialNextDueDate(dueDay: number, referenceYmd?: string): string {
  const today = referenceYmd || getBrazilDateParts().dateStr;
  const [y, m] = today.split('-').map(Number);
  const candidateThisMonth = clampDayInMonth(y, m, dueDay);
  if (candidateThisMonth >= today) {
    return candidateThisMonth;
  }
  const nextMonth = m === 12 ? 1 : m + 1;
  const nextYear = m === 12 ? y + 1 : y;
  return clampDayInMonth(nextYear, nextMonth, dueDay);
}

export function advanceDueDateMonths(currentDueYmd: string, dueDay: number, monthsToAdd = 1): string {
  const [y, m] = currentDueYmd.split('-').map(Number);
  if (!y || !m) return computeInitialNextDueDate(dueDay);
  const totalMonths = y * 12 + (m - 1) + Math.max(1, monthsToAdd);
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = (totalMonths % 12) + 1;
  return clampDayInMonth(nextYear, nextMonth, dueDay);
}

export function computeManagerBillingFields(row: Record<string, unknown>, referenceYmd?: string): {
  status: ManagerBillingStatus;
  daysUntilDue: number;
  overdueDays: number;
  isBlocked: boolean;
  isSuspended: boolean;
} {
  const todayStr = referenceYmd || getBrazilDateParts().dateStr;
  const nextDueDate = String(row.next_due_date);
  const isBlocked = Boolean(row.is_blocked);
  const lastPaymentDate = row.last_payment_date ? String(row.last_payment_date) : null;
  const daysUntilDue = diffDaysYmd(nextDueDate, todayStr);
  const overdueDays = daysUntilDue < 0 ? Math.abs(daysUntilDue) : 0;
  const isSuspended = isBlocked || overdueDays > 3;

  let status: ManagerBillingStatus;
  if (isBlocked) {
    status = 'Bloqueado';
  } else if (daysUntilDue < 0) {
    status = 'Vencido';
  } else if (daysUntilDue === 0) {
    status = 'Vencendo Hoje';
  } else if (daysUntilDue <= 7) {
    status = 'Vencendo em 7 dias';
  } else if (lastPaymentDate) {
    status = 'Pago';
  } else {
    status = 'A Vencer';
  }

  return { status, daysUntilDue, overdueDays, isBlocked, isSuspended };
}

function mapManagerPaymentRow(r: Record<string, unknown>, managerName = '', stationName = ''): ManagerPaymentRecord {
  const methodRaw = String(r.payment_method ?? 'Pix');
  const paymentMethod: PaymentMethod =
    methodRaw === 'Dinheiro' || methodRaw === 'Cartão' || methodRaw === 'Transferência' ? methodRaw : 'Pix';
  return {
    id: String(r.id),
    managerId: String(r.manager_id),
    managerName: String(r.mgr_manager_name ?? managerName),
    stationName: String(r.mgr_station_name ?? stationName),
    referenceMonth: String(r.reference_month),
    amount: Number(r.amount),
    paymentMethod,
    paidAt: String(r.paid_at),
    paidDate: String(r.paid_date),
    dueDateSnapshot: String(r.due_date_snapshot),
    notes: String(r.notes ?? ''),
    recordedBy: String(r.recorded_by ?? 'Dono'),
    createdAt: String(r.created_at),
  };
}

export function listAllManagerPayments(): ManagerPaymentRecord[] {
  const rows = db.prepare(`
    SELECT mp.*, m.manager_name AS mgr_manager_name, m.station_name AS mgr_station_name
    FROM manager_payments mp
    LEFT JOIN managers m ON m.id = mp.manager_id
    ORDER BY mp.paid_at DESC
    LIMIT 500
  `).all() as Record<string, unknown>[];
  return rows.map((r) => mapManagerPaymentRow(r));
}

export function listManagerPaymentsByManager(managerId: string): ManagerPaymentRecord[] {
  const rows = db.prepare(`
    SELECT mp.*, m.manager_name AS mgr_manager_name, m.station_name AS mgr_station_name
    FROM manager_payments mp
    LEFT JOIN managers m ON m.id = mp.manager_id
    WHERE mp.manager_id = ?
    ORDER BY mp.paid_at DESC
    LIMIT 100
  `).all(managerId) as Record<string, unknown>[];
  return rows.map((r) => mapManagerPaymentRow(r));
}

function buildManagerSummary(row: Record<string, unknown>, payments: ManagerPaymentRecord[]): ManagerBillingSummary {
  const billing = computeManagerBillingFields(row);
  return {
    managerId: String(row.id),
    stationName: String(row.station_name),
    address: String(row.address ?? ''),
    managerName: String(row.manager_name),
    whatsapp: String(row.whatsapp ?? ''),
    email: String(row.email ?? ''),
    plan: String(row.plan ?? 'Mensal'),
    monthlyFee: Number(row.monthly_fee ?? 99.9),
    dueDay: Number(row.due_day ?? 10),
    nextDueDate: String(row.next_due_date),
    status: billing.status,
    daysUntilDue: billing.daysUntilDue,
    overdueDays: billing.overdueDays,
    isBlocked: billing.isBlocked,
    isSuspended: billing.isSuspended,
    lastPaymentDate: row.last_payment_date ? String(row.last_payment_date) : null,
    lastReminderAt: row.last_reminder_at ? String(row.last_reminder_at) : null,
    payments,
  };
}

export function getManagerBillingSummary(managerId: string | null | undefined): ManagerBillingSummary | null {
  if (!managerId) return null;
  const row = db.prepare('SELECT * FROM managers WHERE id = ? LIMIT 1').get(managerId) as Record<string, unknown> | undefined;
  if (!row) return null;
  const payments = listManagerPaymentsByManager(managerId);
  return buildManagerSummary(row, payments);
}

export function listManagersWithDetails(): ManagerAccountRecord[] {
  const rows = db.prepare('SELECT * FROM managers ORDER BY created_at DESC').all() as Record<string, unknown>[];
  const allUsers = listUsers();
  const allBikes = listBikes();
  const allPayments = listAllManagerPayments();

  return rows.map((r) => {
    const id = String(r.id);
    const payments = allPayments.filter((p) => p.managerId === id);
    const summary = buildManagerSummary(r, payments);

    const linkedOp =
      allUsers.find((u) => u.id === (r.operator_user_id ? String(r.operator_user_id) : '')) ||
      allUsers.find((u) => u.managerId === id && u.role === 'operador') ||
      null;
    const linkedMgr =
      allUsers.find((u) => u.id === (r.manager_user_id ? String(r.manager_user_id) : '')) ||
      allUsers.find((u) => u.managerId === id && (u.role === 'admin' || u.role === 'gerente')) ||
      null;

    const stationBikes = allBikes.filter((b) => b.managerId === id);
    const parkedBikesCount = stationBikes.filter((b) => b.status === 'Guardada').length;
    const totalRevenueBikes = stationBikes.reduce((sum, b) => sum + (b.feeCharged || 0), 0);

    return {
      ...summary,
      id,
      createdAt: String(r.created_at),
      notes: String(r.notes ?? ''),
      operatorUser: linkedOp,
      managerUser: linkedMgr,
      parkedBikesCount,
      totalBikesCount: stationBikes.length,
      totalRevenueBikes: Number(totalRevenueBikes.toFixed(2)),
    };
  });
}

export function getManagerDetailsById(managerId: string): ManagerAccountRecord | null {
  return listManagersWithDetails().find((m) => m.id === managerId) || null;
}

export function createManagerWithAccesses(
  input: {
    stationName: string;
    address: string;
    managerName: string;
    whatsapp: string;
    email: string;
    plan?: string;
    monthlyFee?: number;
    dueDay?: number;
    nextDueDate?: string;
    notes?: string;
    operator?: {
      fullName: string;
      username: string;
      password: string;
    } | null;
    managerAccess?: {
      fullName: string;
      username: string;
      password: string;
      googleEmail?: string;
    } | null;
  },
  actorUsername: string,
): ManagerAccountRecord {
  const managerId = crypto.randomUUID();
  const nowIso = new Date().toISOString();
  const stationName = input.stationName.trim();
  const address = (input.address || '').trim();
  const managerName = input.managerName.trim() || input.managerAccess?.fullName?.trim() || stationName;
  const whatsapp = (input.whatsapp || '').trim();
  const email = (input.email || '').trim().toLowerCase();
  const plan = (input.plan || 'Mensal').trim() || 'Mensal';
  const monthlyFee = Math.max(0, Number(input.monthlyFee ?? 99.9));
  const dueDay = Math.min(31, Math.max(1, Math.round(Number(input.dueDay ?? 10))));
  const nextDueDate =
    input.nextDueDate && /^\d{4}-\d{2}-\d{2}$/.test(input.nextDueDate)
      ? input.nextDueDate
      : computeInitialNextDueDate(dueDay);

  if (!input.operator && !input.managerAccess) {
    throw new Error('Configure pelo menos um acesso (Operador ou Painel do Gestor).');
  }

  db.exec('BEGIN IMMEDIATE;');
  try {
    let opUserId: string | null = null;
    let mgrUserId: string | null = null;

    if (input.operator) {
      const op = createUser(
        {
          username: input.operator.username.trim().toLowerCase(),
          fullName: input.operator.fullName.trim() || 'Operador',
          password: input.operator.password,
          role: 'operador',
          permissions: defaultPermissionsForRole('operador'),
          managerId,
          stationName,
          address,
        },
        actorUsername,
      );
      opUserId = op.id;
    }

    if (input.managerAccess) {
      const mgr = createUser(
        {
          username: input.managerAccess.username.trim().toLowerCase(),
          fullName: input.managerAccess.fullName.trim() || managerName,
          password: input.managerAccess.password,
          role: 'admin',
          permissions: defaultPermissionsForRole('admin'),
          managerId,
          stationName,
          address,
          whatsapp,
          email,
          googleEmail: input.managerAccess.googleEmail?.trim().toLowerCase() || email,
        },
        actorUsername,
      );
      mgrUserId = mgr.id;
    }

    db.prepare(`
      INSERT INTO managers (
        id, station_name, address, manager_name, whatsapp, email, plan, monthly_fee,
        due_day, next_due_date, is_blocked, last_payment_date, last_reminder_at, notes,
        operator_user_id, manager_user_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, NULL, ?, ?, ?, ?, ?)
    `).run(
      managerId,
      stationName,
      address,
      managerName,
      whatsapp,
      email,
      plan,
      monthlyFee,
      dueDay,
      nextDueDate,
      (input.notes || '').trim(),
      opUserId,
      mgrUserId,
      nowIso,
      nowIso,
    );

    logAudit(
      actorUsername,
      'CADASTRO_GESTOR',
      'manager',
      managerId,
      `Bicicletário "${stationName}" · Gestor: ${managerName} · Plano ${plan} (R$ ${monthlyFee.toFixed(2)}, venc. ${nextDueDate})`,
    );

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  return getManagerDetailsById(managerId)!;
}

export function updateManagerWithAccesses(
  managerId: string,
  patch: Partial<{
    stationName: string;
    address: string;
    managerName: string;
    whatsapp: string;
    email: string;
    plan: string;
    monthlyFee: number;
    dueDay: number;
    nextDueDate: string;
    isBlocked: boolean;
    lastPaymentDate: string | null;
    notes: string;
    operatorPatch: {
      fullName?: string;
      username?: string;
      password?: string;
      active?: boolean;
    };
    managerPatch: {
      fullName?: string;
      username?: string;
      password?: string;
      googleEmail?: string;
      active?: boolean;
    };
  }>,
  actorUsername: string,
): ManagerAccountRecord | null {
  const existing = db.prepare('SELECT * FROM managers WHERE id = ? LIMIT 1').get(managerId) as Record<string, unknown> | undefined;
  if (!existing) return null;

  const nowIso = new Date().toISOString();
  const nextStationName = patch.stationName !== undefined ? patch.stationName.trim() : String(existing.station_name);
  const nextAddress = patch.address !== undefined ? patch.address.trim() : String(existing.address ?? '');
  const nextManagerName = patch.managerName !== undefined ? patch.managerName.trim() : String(existing.manager_name);
  const nextWhatsapp = patch.whatsapp !== undefined ? patch.whatsapp.trim() : String(existing.whatsapp ?? '');
  const nextEmail = patch.email !== undefined ? patch.email.trim().toLowerCase() : String(existing.email ?? '');
  const nextPlan = patch.plan !== undefined ? patch.plan.trim() : String(existing.plan ?? 'Mensal');
  const nextFee = patch.monthlyFee !== undefined ? Math.max(0, Number(patch.monthlyFee)) : Number(existing.monthly_fee ?? 99.9);
  const nextDueDay = patch.dueDay !== undefined ? Math.min(31, Math.max(1, Math.round(Number(patch.dueDay)))) : Number(existing.due_day ?? 10);
  const nextDueDate =
    patch.nextDueDate !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(patch.nextDueDate)
      ? patch.nextDueDate
      : String(existing.next_due_date);
  const nextBlocked = patch.isBlocked !== undefined ? (patch.isBlocked ? 1 : 0) : Number(existing.is_blocked ?? 0);
  const nextLastPay =
    patch.lastPaymentDate !== undefined
      ? patch.lastPaymentDate
      : (existing.last_payment_date ? String(existing.last_payment_date) : null);
  const nextNotes = patch.notes !== undefined ? patch.notes.trim() : String(existing.notes ?? '');

  let opUserId = existing.operator_user_id ? String(existing.operator_user_id) : null;
  let mgrUserId = existing.manager_user_id ? String(existing.manager_user_id) : null;

  db.prepare(`
    UPDATE managers SET
      station_name = ?, address = ?, manager_name = ?, whatsapp = ?, email = ?,
      plan = ?, monthly_fee = ?, due_day = ?, next_due_date = ?, is_blocked = ?,
      last_payment_date = ?, notes = ?, updated_at = ?
    WHERE id = ?
  `).run(
    nextStationName,
    nextAddress,
    nextManagerName,
    nextWhatsapp,
    nextEmail,
    nextPlan,
    nextFee,
    nextDueDay,
    nextDueDate,
    nextBlocked,
    nextLastPay,
    nextNotes,
    nowIso,
    managerId,
  );

  // Sincroniza nome/endereço nos usuários e bikes vinculadas
  db.prepare('UPDATE users SET station_name = ?, address = ? WHERE manager_id = ?').run(nextStationName, nextAddress, managerId);
  db.prepare('UPDATE bikes SET station_name = ? WHERE manager_id = ?').run(nextStationName, managerId);

  if (patch.operatorPatch) {
    if (opUserId) {
      updateUser(opUserId, { ...patch.operatorPatch, stationName: nextStationName, address: nextAddress }, actorUsername);
    } else if (patch.operatorPatch.username && patch.operatorPatch.password && patch.operatorPatch.password.length >= 6) {
      const createdOp = createUser(
        {
          username: patch.operatorPatch.username.trim().toLowerCase(),
          fullName: patch.operatorPatch.fullName?.trim() || 'Operador',
          password: patch.operatorPatch.password,
          role: 'operador',
          permissions: defaultPermissionsForRole('operador'),
          managerId,
          stationName: nextStationName,
          address: nextAddress,
        },
        actorUsername,
      );
      opUserId = createdOp.id;
      db.prepare('UPDATE managers SET operator_user_id = ? WHERE id = ?').run(opUserId, managerId);
    }
  }

  if (patch.managerPatch) {
    if (mgrUserId) {
      updateUser(
        mgrUserId,
        { ...patch.managerPatch, stationName: nextStationName, address: nextAddress, whatsapp: nextWhatsapp, email: nextEmail },
        actorUsername,
      );
    } else if (patch.managerPatch.username && patch.managerPatch.password && patch.managerPatch.password.length >= 6) {
      const createdMgr = createUser(
        {
          username: patch.managerPatch.username.trim().toLowerCase(),
          fullName: patch.managerPatch.fullName?.trim() || nextManagerName,
          password: patch.managerPatch.password,
          role: 'admin',
          permissions: defaultPermissionsForRole('admin'),
          managerId,
          stationName: nextStationName,
          address: nextAddress,
          whatsapp: nextWhatsapp,
          email: nextEmail,
          googleEmail: patch.managerPatch.googleEmail || nextEmail,
        },
        actorUsername,
      );
      mgrUserId = createdMgr.id;
      db.prepare('UPDATE managers SET manager_user_id = ? WHERE id = ?').run(mgrUserId, managerId);
    }
  }

  logAudit(actorUsername, 'EDICAO_GESTOR', 'manager', managerId, `Dados de ${nextStationName} (${nextManagerName}) atualizados (venc. ${nextDueDate})`);
  return getManagerDetailsById(managerId);
}

export function toggleManagerBlocked(managerId: string, blocked: boolean, actorUsername: string): ManagerAccountRecord | null {
  const existing = db.prepare('SELECT * FROM managers WHERE id = ? LIMIT 1').get(managerId) as Record<string, unknown> | undefined;
  if (!existing) return null;
  const nowIso = new Date().toISOString();
  db.prepare('UPDATE managers SET is_blocked = ?, updated_at = ? WHERE id = ?').run(blocked ? 1 : 0, nowIso, managerId);

  if (blocked) {
    const linkedUsers = db.prepare('SELECT id FROM users WHERE manager_id = ?').all(managerId) as { id: string }[];
    for (const u of linkedUsers) {
      revokeAllUserSessions(u.id, 'operator');
    }
  }

  logAudit(
    actorUsername,
    blocked ? 'BLOQUEIO_GESTOR' : 'DESBLOQUEIO_GESTOR',
    'manager',
    managerId,
    `${blocked ? 'Acesso bloqueado' : 'Acesso desbloqueado'} para ${String(existing.station_name)} (${String(existing.manager_name)})`,
  );
  return getManagerDetailsById(managerId);
}

export function deleteManagerAndAccesses(managerId: string, actorUsername: string): boolean {
  const existing = db.prepare('SELECT * FROM managers WHERE id = ? LIMIT 1').get(managerId) as Record<string, unknown> | undefined;
  if (!existing) return false;

  db.exec('BEGIN IMMEDIATE;');
  try {
    const linkedUsers = db.prepare('SELECT id, username FROM users WHERE manager_id = ?').all(managerId) as { id: string; username: string }[];
    for (const u of linkedUsers) {
      if (u.username.toLowerCase() === 'pedalpoint.oficia@gmail.com') continue;
      revokeAllUserSessions(u.id);
      db.prepare('DELETE FROM users WHERE id = ?').run(u.id);
    }
    db.prepare('DELETE FROM manager_payments WHERE manager_id = ?').run(managerId);
    db.prepare('DELETE FROM managers WHERE id = ?').run(managerId);
    logAudit(
      actorUsername,
      'EXCLUSAO_GESTOR',
      'manager',
      managerId,
      `Bicicletário "${String(existing.station_name)}" e seus acessos excluídos`,
    );
    db.exec('COMMIT;');
    return true;
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export function recordManagerPayment(
  input: {
    managerId: string;
    amount?: number;
    paymentMethod?: PaymentMethod;
    paidDate?: string;
    referenceMonth?: string;
    notes?: string;
    advanceMonths?: number;
  },
  actorUsername: string,
): { manager: ManagerAccountRecord; payment: ManagerPaymentRecord } | null {
  const existing = db.prepare('SELECT * FROM managers WHERE id = ? LIMIT 1').get(input.managerId) as Record<string, unknown> | undefined;
  if (!existing) return null;

  const { dateStr, iso } = getBrazilDateParts(new Date());
  const paidDate = input.paidDate && /^\d{4}-\d{2}-\d{2}$/.test(input.paidDate) ? input.paidDate : dateStr;
  const amount = Math.max(0, Number(input.amount ?? existing.monthly_fee ?? 99.9));
  const paymentMethod: PaymentMethod =
    input.paymentMethod === 'Dinheiro' || input.paymentMethod === 'Cartão' || input.paymentMethod === 'Transferência'
      ? input.paymentMethod
      : 'Pix';
  const currentDue = String(existing.next_due_date);
  const dueDay = Number(existing.due_day ?? 10);
  const advanceMonths = Math.max(1, Math.round(Number(input.advanceMonths ?? 1)));
  const referenceMonth = input.referenceMonth && /^\d{4}-\d{2}$/.test(input.referenceMonth) ? input.referenceMonth : currentDue.slice(0, 7);

  // Calcula novo vencimento avançando a partir do vencimento atual (ou de hoje se muito antigo para frente)
  const nextDueBase = currentDue < paidDate ? clampDayInMonth(Number(paidDate.slice(0, 4)), Number(paidDate.slice(5, 7)), dueDay) : currentDue;
  let nextDueDate = advanceDueDateMonths(nextDueBase, dueDay, advanceMonths);
  if (nextDueDate <= paidDate) {
    nextDueDate = advanceDueDateMonths(paidDate, dueDay, advanceMonths);
  }

  const paymentId = crypto.randomUUID();
  const nowIso = iso;

  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare(`
      INSERT INTO manager_payments (
        id, manager_id, reference_month, amount, payment_method, paid_at, paid_date,
        due_date_snapshot, notes, recorded_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      paymentId,
      input.managerId,
      referenceMonth,
      amount,
      paymentMethod,
      nowIso,
      paidDate,
      currentDue,
      (input.notes || '').trim(),
      actorUsername,
      nowIso,
    );

    db.prepare(`
      UPDATE managers
      SET next_due_date = ?, last_payment_date = ?, is_blocked = 0, updated_at = ?
      WHERE id = ?
    `).run(nextDueDate, paidDate, nowIso, input.managerId);

    logAudit(
      actorUsername,
      'PAGAMENTO_MENSALIDADE_GESTOR',
      'payment',
      paymentId,
      `Pagamento R$ ${amount.toFixed(2)} (${paymentMethod}) para "${String(existing.station_name)}" · Ref. ${referenceMonth} · Próx. venc. ${nextDueDate}`,
    );

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  const manager = getManagerDetailsById(input.managerId)!;
  const payment = manager.payments.find((p) => p.id === paymentId)!;
  return { manager, payment };
}

export function sendManagerPaymentReminder(
  managerId: string,
  actorUsername: string,
): { manager: ManagerAccountRecord; message: string; whatsappUrl: string | null } | null {
  const manager = getManagerDetailsById(managerId);
  if (!manager) return null;
  const nowIso = new Date().toISOString();
  db.prepare('UPDATE managers SET last_reminder_at = ?, updated_at = ? WHERE id = ?').run(nowIso, nowIso, managerId);

  const [y, m, d] = manager.nextDueDate.split('-');
  const dueBR = `${d}/${m}/${y}`;
  const feeStr = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(manager.monthlyFee);
  const statusPhrase =
    manager.daysUntilDue < 0
      ? `venceu em ${dueBR} (${manager.overdueDays} dia(s) em atraso)`
      : manager.daysUntilDue === 0
        ? `vence hoje (${dueBR})`
        : `vence em ${dueBR} (faltam ${manager.daysUntilDue} dia(s))`;

  const message = `Olá, ${manager.managerName}! Lembrete PedalPoint referente ao bicicletário "${manager.stationName}": sua mensalidade (${manager.plan}) no valor de ${feeStr} ${statusPhrase}. Por favor, regularize via Pix (pedalpoint.oficia@gmail.com) para manter o acesso ativo.`;
  const phoneDigits = manager.whatsapp.replace(/\D/g, '');
  const fullDigits = phoneDigits.length >= 10 && !phoneDigits.startsWith('55') ? `55${phoneDigits}` : phoneDigits;
  const whatsappUrl = fullDigits.length >= 10 ? `https://wa.me/${fullDigits}?text=${encodeURIComponent(message)}` : null;

  logAudit(
    actorUsername,
    'LEMBRETE_COBRANCA_ENVIADO',
    'manager',
    managerId,
    `Lembrete registrado para ${manager.managerName} (${manager.stationName}) · Status: ${manager.status}`,
  );

  return { manager: getManagerDetailsById(managerId)!, message, whatsappUrl };
}

export function getOwnerSaasOverview(): OwnerSaasOverview {
  const managers = listManagersWithDetails();
  const payments = listAllManagerPayments();
  const allBikes = listBikes();
  const { dateStr } = getBrazilDateParts(new Date());
  const currentMonth = dateStr.slice(0, 7);

  const activeManagersCount = managers.filter((m) => !m.isBlocked).length;
  const mrr = Number(
    managers
      .filter((m) => !m.isBlocked)
      .reduce((sum, m) => sum + (m.monthlyFee || 0), 0)
      .toFixed(2),
  );
  const receivedToday = Number(
    payments
      .filter((p) => p.paidDate === dateStr)
      .reduce((sum, p) => sum + (p.amount || 0), 0)
      .toFixed(2),
  );
  const receivableThisMonth = Number(
    managers
      .filter((m) => !m.isBlocked && m.status !== 'Pago' && (m.nextDueDate.startsWith(currentMonth) || m.daysUntilDue < 0))
      .reduce((sum, m) => sum + (m.monthlyFee || 0), 0)
      .toFixed(2),
  );
  const delinquentManagersCount = managers.filter((m) => m.status === 'Vencido' || m.status === 'Bloqueado').length;
  const dueTodayCount = managers.filter((m) => m.status === 'Vencendo Hoje').length;
  const dueIn7DaysCount = managers.filter((m) => m.status === 'Vencendo em 7 dias').length;
  const totalParkedBikesAllStations = allBikes.filter((b) => b.status === 'Guardada').length;

  // Série dos últimos 30 dias de receita dos gestores
  const todayUtc = parseYmdUtc(dateStr);
  const rev30Map = new Map<string, { amount: number; count: number }>();
  for (let i = 29; i >= 0; i--) {
    const dStr = formatUtcDateYmd(todayUtc - i * 86400000);
    rev30Map.set(dStr, { amount: 0, count: 0 });
  }
  for (const p of payments) {
    const slot = rev30Map.get(p.paidDate);
    if (slot) {
      slot.amount += p.amount || 0;
      slot.count += 1;
    }
  }
  const revenueLast30Days = Array.from(rev30Map.entries()).map(([date, v]) => ({
    date,
    amount: Number(v.amount.toFixed(2)),
    count: v.count,
  }));

  // Ocupação por bicicletário
  const occupancyByStation = managers.map((m) => ({
    managerId: m.id,
    stationName: m.stationName,
    parked: m.parkedBikesCount,
    totalBikes: m.totalBikesCount,
    monthlyRevenueBikes: Number(
      allBikes
        .filter((b) => b.managerId === m.id && b.entryDate.startsWith(currentMonth))
        .reduce((s, b) => s + (b.feeCharged || 0), 0)
        .toFixed(2),
    ),
    status: m.status,
  }));

  // Novos gestores por mês (últimos 6 meses)
  const [curY, curM] = dateStr.split('-').map(Number);
  const monthMap = new Map<string, number>();
  for (let offset = 5; offset >= 0; offset--) {
    const totalM = curY * 12 + (curM - 1) - offset;
    const my = Math.floor(totalM / 12);
    const mm = String((totalM % 12) + 1).padStart(2, '0');
    monthMap.set(`${my}-${mm}`, 0);
  }
  for (const m of managers) {
    const key = m.createdAt.slice(0, 7);
    if (monthMap.has(key)) {
      monthMap.set(key, (monthMap.get(key) || 0) + 1);
    }
  }
  const newManagersByMonth = Array.from(monthMap.entries()).map(([month, count]) => ({
    month,
    count,
  }));

  return {
    activeManagersCount,
    mrr,
    receivedToday,
    receivableThisMonth,
    delinquentManagersCount,
    dueTodayCount,
    dueIn7DaysCount,
    totalParkedBikesAllStations,
    revenueLast30Days,
    occupancyByStation,
    newManagersByMonth,
  };
}

export function backfillManagersAndLinks(): void {
  const orphanUsers = db.prepare(`
    SELECT * FROM users
    WHERE manager_id IS NULL
      AND lower(username) NOT IN ('pedalpoint.oficia@gmail.com', 'admin')
    ORDER BY created_at ASC
  `).all() as Record<string, unknown>[];

  if (orphanUsers.length > 0) {
    const groups = new Map<string, Record<string, unknown>[]>();
    for (const u of orphanUsers) {
      const key = String(u.station_name || '').trim() || 'Bicicletário Principal';
      const list = groups.get(key) || [];
      list.push(u);
      groups.set(key, list);
    }

    for (const [stationKey, members] of groups.entries()) {
      const existingMgr = db
        .prepare('SELECT id FROM managers WHERE lower(station_name) = lower(?) LIMIT 1')
        .get(stationKey) as { id: string } | undefined;

      let managerId: string;
      const opMember = members.find((u) => String(u.role) === 'operador') || null;
      const admMember = members.find((u) => String(u.role) === 'admin' || String(u.role) === 'gerente') || null;

      if (existingMgr) {
        managerId = existingMgr.id;
      } else {
        managerId = crypto.randomUUID();
        const nowIso = new Date().toISOString();
        const rep = admMember || opMember || members[0];
        const address = String(rep.address ?? '');
        const managerName = String(admMember?.full_name || opMember?.full_name || 'Gestor Principal');
        const email = String(admMember?.google_email || '');
        const nextDueDate = computeInitialNextDueDate(10);

        db.prepare(`
          INSERT INTO managers (
            id, station_name, address, manager_name, whatsapp, email, plan, monthly_fee,
            due_day, next_due_date, is_blocked, last_payment_date, last_reminder_at, notes,
            operator_user_id, manager_user_id, created_at, updated_at
          ) VALUES (?, ?, ?, ?, '', ?, 'Mensal', 99.90, 10, ?, 0, NULL, NULL, 'Migrado automaticamente', ?, ?, ?, ?)
        `).run(
          managerId,
          stationKey,
          address,
          managerName,
          email,
          nextDueDate,
          opMember ? String(opMember.id) : null,
          admMember ? String(admMember.id) : null,
          String(rep.created_at || nowIso),
          nowIso,
        );
      }

      for (const m of members) {
        db.prepare('UPDATE users SET manager_id = ?, station_name = ? WHERE id = ?').run(
          managerId,
          stationKey,
          String(m.id),
        );
      }
    }
  }

  // Vincula bicicletas antigas que ainda não possuem manager_id ao primeiro bicicletário existente
  const firstManager = db.prepare('SELECT id, station_name FROM managers ORDER BY created_at ASC LIMIT 1').get() as
    | { id: string; station_name: string }
    | undefined;
  if (firstManager) {
    db.prepare("UPDATE bikes SET manager_id = ?, station_name = ? WHERE manager_id IS NULL OR manager_id = ''").run(
      firstManager.id,
      firstManager.station_name,
    );
  }
}

backfillManagersAndLinks();
