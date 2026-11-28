import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { generateSecret, generateURI, verifySync } from 'otplib';
import QRCode from 'qrcode';
import type { UserPermissions, UserRole } from '../src/types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function loadOrCreateKeyFile(filename: string): string {
  const fullPath = path.join(DATA_DIR, filename);
  try {
    if (fs.existsSync(fullPath)) {
      const existing = fs.readFileSync(fullPath, 'utf8').trim();
      if (existing.length >= 64) return existing;
    }
  } catch {
    // continua para gerar nova chave
  }
  const generated = crypto.randomBytes(32).toString('hex');
  try {
    fs.writeFileSync(fullPath, generated, { encoding: 'utf8', mode: 0o600 });
  } catch (err) {
    console.warn(`Aviso: não foi possível salvar ${filename}:`, err);
  }
  return generated;
}

export const SESSION_SECRET =
  (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim()) || loadOrCreateKeyFile('.session.key');

const MASTER_ENCRYPTION_KEY_HEX =
  (process.env.TOTP_ENCRYPTION_KEY && process.env.TOTP_ENCRYPTION_KEY.trim()) ||
  loadOrCreateKeyFile('.master.key');

const AES_KEY = crypto.createHash('sha256').update(MASTER_ENCRYPTION_KEY_HEX).digest();

// ─── Senhas (scrypt com sal aleatório) ───────────────────────────────────────
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

// ─── Criptografia em Repouso (AES-256-GCM) para Segredos TOTP ────────────────
export function encryptSecret(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', AES_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${authTag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptSecret(ciphertext: string): string {
  const parts = ciphertext.split('.');
  if (parts.length !== 3) {
    throw new Error('Formato de segredo criptografado inválido.');
  }
  const [ivB64, tagB64, dataB64] = parts;
  const iv = Buffer.from(ivB64, 'base64url');
  const authTag = Buffer.from(tagB64, 'base64url');
  const encrypted = Buffer.from(dataB64, 'base64url');
  const decipher = crypto.createDecipheriv('aes-256-gcm', AES_KEY, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString('utf8');
}

// ─── Hash SHA-256 de Tokens de Sessão ────────────────────────────────────────
export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

// ─── RBAC: Permissões Padrão por Perfil ──────────────────────────────────────
export function defaultPermissionsForRole(role: UserRole): UserPermissions {
  if (role === 'admin') {
    return {
      editRecords: true,
      deleteRecords: true,
      editPricing: true,
      manageUsers: true,
      backupRestore: true,
      viewReports: true,
    };
  }
  if (role === 'gerente') {
    return {
      editRecords: true,
      deleteRecords: false,
      editPricing: true,
      manageUsers: false,
      backupRestore: false,
      viewReports: true,
    };
  }
  return {
    editRecords: false,
    deleteRecords: false,
    editPricing: false,
    manageUsers: false,
    backupRestore: false,
    viewReports: false,
  };
}

// ─── Autenticação 2FA TOTP (Google Authenticator / Microsoft Authenticator) ───
export function generateTotpSecret(): string {
  return generateSecret();
}

export async function generateTotpQrData(
  username: string,
  secret: string,
): Promise<{ otpauthUri: string; qrCodeDataUrl: string; manualKey: string }> {
  const otpauthUri = generateURI({
    issuer: 'PedalPoint',
    label: username,
    secret,
  });
  const qrCodeDataUrl = await QRCode.toDataURL(otpauthUri, {
    width: 240,
    margin: 2,
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });
  return {
    otpauthUri,
    qrCodeDataUrl,
    manualKey: secret,
  };
}

export function verifyTotpCode(
  code: string,
  secret: string,
): { valid: boolean; timeStep?: number } {
  const clean = String(code ?? '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean)) {
    return { valid: false };
  }
  try {
    const res = verifySync({
      token: clean,
      secret,
      epochTolerance: 30, // aceita janela atual e +-30s para pequenos desvios de relógio
    }) as { valid: boolean; timeStep?: number; delta?: number; epoch?: number };
    if (res.valid) {
      return { valid: true, timeStep: res.timeStep };
    }
    return { valid: false };
  } catch {
    return { valid: false };
  }
}

// ─── Utilitário de Cookies ───────────────────────────────────────────────────
export const OWNER_COOKIE_NAME = 'pp_owner_token';
export const MANAGER_COOKIE_NAME = 'pp_mgr_token';
export const OPERATOR_COOKIE_NAME = 'pp_op_token';

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

// ─── Rate Limiting em Memória ────────────────────────────────────────────────
interface RateBucketEntry {
  failures: number;
  firstFailureAt: number;
  blockedUntil: number;
}

const rateBuckets = new Map<string, RateBucketEntry>();

// Limpeza periódica de buckets expirados para evitar memory leak
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of rateBuckets.entries()) {
    // Remove entradas bloqueadas que já passaram 30min após o bloqueio expirar
    if (entry.blockedUntil < now && now - entry.firstFailureAt > 30 * 60 * 1000) {
      rateBuckets.delete(key);
    }
  }
}, 10 * 60 * 1000); // Executar a cada 10 minutos

export function checkRateLimit(
  bucket: string,
  key: string,
): { allowed: boolean; retryAfterSeconds: number } {
  const composite = `${bucket}:${key}`;
  const entry = rateBuckets.get(composite);
  if (!entry) return { allowed: true, retryAfterSeconds: 0 };
  const now = Date.now();
  if (entry.blockedUntil > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.blockedUntil - now) / 1000)),
    };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordRateFailure(
  bucket: string,
  key: string,
  maxAttempts = 5,
  windowMs = 15 * 60 * 1000,
  blockDurationMs = 15 * 60 * 1000,
): { blocked: boolean; remainingAttempts: number; retryAfterSeconds: number } {
  const composite = `${bucket}:${key}`;
  const now = Date.now();
  const current = rateBuckets.get(composite);

  if (!current || now - current.firstFailureAt > windowMs) {
    rateBuckets.set(composite, {
      failures: 1,
      firstFailureAt: now,
      blockedUntil: 0,
    });
    return {
      blocked: false,
      remainingAttempts: Math.max(0, maxAttempts - 1),
      retryAfterSeconds: 0,
    };
  }

  const nextFailures = current.failures + 1;
  if (nextFailures >= maxAttempts) {
    current.failures = nextFailures;
    current.blockedUntil = now + blockDurationMs;
    return {
      blocked: true,
      remainingAttempts: 0,
      retryAfterSeconds: Math.ceil(blockDurationMs / 1000),
    };
  }

  current.failures = nextFailures;
  return {
    blocked: false,
    remainingAttempts: Math.max(0, maxAttempts - nextFailures),
    retryAfterSeconds: 0,
  };
}

export function clearRateFailures(bucket: string, key: string): void {
  rateBuckets.delete(`${bucket}:${key}`);
}
