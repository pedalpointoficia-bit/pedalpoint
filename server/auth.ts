import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import {
  clearRateFailures,
  checkRateLimit,
  decryptSecret,
  defaultPermissionsForRole,
  encryptSecret,
  generateTotpQrData,
  generateTotpSecret,
  hashPassword,
  hashToken,
  MANAGER_COOKIE_NAME,
  OPERATOR_COOKIE_NAME,
  OWNER_COOKIE_NAME,
  parseCookies,
  recordRateFailure,
  SESSION_SECRET,
  verifyPassword,
  verifyTotpCode,
} from './security.ts';
import {
  getSessionWithUserByTokenHash,
  logAudit,
  type SessionWithUserRecord,
} from './db.ts';
import type { SessionScope, UserAccount, UserPermissions, UserRole } from '../src/types.ts';

export {
  clearRateFailures,
  checkRateLimit,
  decryptSecret,
  defaultPermissionsForRole,
  encryptSecret,
  generateTotpQrData,
  generateTotpSecret,
  hashPassword,
  hashToken,
  MANAGER_COOKIE_NAME,
  OPERATOR_COOKIE_NAME,
  OWNER_COOKIE_NAME,
  parseCookies,
  recordRateFailure,
  verifyPassword,
  verifyTotpCode,
};

const OPERATOR_TOKEN_TTL_MS = 1000 * 60 * 60 * 12; // 12 horas
const OWNER_TOKEN_TTL_MS = 1000 * 60 * 60 * 8; // 8 horas

export interface TokenPayload {
  sid: string;
  userId: string;
  username: string;
  role: UserRole;
  scope: SessionScope;
  twoFactorVerified: boolean;
  exp: number;
}

export function getTokenTtlMs(scope: SessionScope): number {
  return scope === 'owner' ? OWNER_TOKEN_TTL_MS : OPERATOR_TOKEN_TTL_MS;
}

export function createSessionToken(params: {
  sessionId: string;
  user: UserAccount;
  scope: SessionScope;
  twoFactorVerified: boolean;
  ttlMs?: number;
}): { token: string; expiresAt: string } {
  const ttl = params.ttlMs ?? getTokenTtlMs(params.scope);
  const expMs = Date.now() + ttl;
  const payload: TokenPayload = {
    sid: params.sessionId,
    userId: params.user.id,
    username: params.user.username,
    role: params.user.role,
    scope: params.scope,
    twoFactorVerified: params.twoFactorVerified,
    exp: expMs,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return {
    token: `${encoded}.${sig}`,
    expiresAt: new Date(expMs).toISOString(),
  };
}

export function verifySessionTokenFormat(token: string): TokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!payload.exp || Date.now() > payload.exp) return null;
    if (!payload.sid || !payload.userId || !payload.scope) return null;
    return payload;
  } catch {
    return null;
  }
}

export function getClientIp(req: Request): string {
  // Prioriza CF-Connecting-IP (IP real quando tráfego passa pelo Cloudflare)
  const cfIp = req.headers['cf-connecting-ip'];
  if (typeof cfIp === 'string' && cfIp.trim()) return cfIp.trim();
  // Fallback: X-Forwarded-For (primeiro IP da lista)
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) return xff.split(',')[0].trim();
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const raw = header.slice('Bearer '.length).trim();
    return raw || null;
  }
  return null;
}

export function resolveDbSessionFromToken(token: string | null): SessionWithUserRecord | null {
  if (!token) return null;
  const parsed = verifySessionTokenFormat(token);
  if (!parsed) return null;
  const tokenDigest = hashToken(token);
  const record = getSessionWithUserByTokenHash(tokenDigest);
  if (!record) return null;
  if (record.session.id !== parsed.sid) return null;
  if (record.session.revokedAt) return null;
  if (new Date(record.session.expiresAt).getTime() <= Date.now()) return null;
  if (!record.user.active) return null;
  return record;
}

export interface AuthenticatedRequest extends Request {
  authUser?: UserAccount;
  authSessionId?: string;
  authScope?: SessionScope;
  authTwoFactorVerified?: boolean;
  authTokenRaw?: string;
}

/**
 * Middleware exclusivo do Proprietário (Painel do Dono / APIs administrativas).
 * Rejeita explicitamente:
 *  - requisições sem sessão válida (401)
 *  - sessões de operador tentando acessar área administrativa (403 + audit log)
 *  - sessões sem verificação completa de 2FA (403 + audit log)
 *  - usuários sem função administrativa ou desativados (403 + audit log)
 */
export function requireOwnerAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const cookies = parseCookies(req.headers.cookie);
  const bearer = extractBearerToken(req);
  const ownerCookie = cookies[OWNER_COOKIE_NAME] || null;
  const opCookie = cookies[OPERATOR_COOKIE_NAME] || null;

  // Prioridade: Bearer explícito ou cookie do proprietário; se só houver cookie do operador, vamos detectar e registrar tentativa!
  const candidateToken = bearer || ownerCookie;
  let resolved = resolveDbSessionFromToken(candidateToken);

  if (!resolved && !candidateToken && opCookie) {
    const opResolved = resolveDbSessionFromToken(opCookie);
    if (opResolved) {
      resolved = opResolved;
    }
  }

  if (!resolved) {
    // Se enviou um bearer que é inválido ou expirado
    if (bearer) {
      logAudit('desconhecido', 'ACESSO_NAO_AUTORIZADO_TOKEN', 'auth', null, `Token inválido/expirado em ${req.method} ${req.originalUrl} (IP ${getClientIp(req)})`);
    }
    res.status(401).json({ error: 'Sessão administrativa não autenticada ou expirada.' });
    return;
  }

  // Verificar se um operador tentou usar sua sessão na área do proprietário
  if (resolved.session.scope !== 'owner' || resolved.user.role !== 'admin') {
    logAudit(
      resolved.user.username,
      'TENTATIVA_ACESSO_NAO_AUTORIZADO',
      'auth',
      resolved.user.id,
      `Bloqueado acesso de '${resolved.user.role}' (scope=${resolved.session.scope}) à rota administrativa ${req.method} ${req.originalUrl} (IP ${getClientIp(req)})`,
    );
    res.status(403).json({
      error: 'Acesso negado. Operadores não possuem permissão para acessar funções ou rotas administrativas.',
    });
    return;
  }

  // Garantir verificação obrigatória em duas etapas (2FA)
  if (!resolved.session.twoFactorVerified) {
    logAudit(
      resolved.user.username,
      'ACESSO_NEGADO_SEM_2FA',
      'auth',
      resolved.user.id,
      `Sessão sem verificação de 2ª etapa bloqueada em ${req.method} ${req.originalUrl}`,
    );
    res.status(403).json({
      error: 'Verificação em duas etapas obrigatória para acessar o painel administrativo.',
    });
    return;
  }

  req.authUser = resolved.user;
  req.authSessionId = resolved.session.id;
  req.authScope = resolved.session.scope;
  req.authTwoFactorVerified = resolved.session.twoFactorVerified;
  req.authTokenRaw = candidateToken || undefined;
  next();
}

/**
 * Verificação de permissão RBAC no servidor (nunca confia no cliente).
 * Deve ser usada sempre em conjunto com requireOwnerAuth.
 */
export function requireOwnerPermission(permission: keyof UserPermissions) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const user = req.authUser;
    if (!user || req.authScope !== 'owner' || !req.authTwoFactorVerified) {
      res.status(401).json({ error: 'Sessão administrativa não autenticada.' });
      return;
    }
    // Somente proprietário (role === 'admin' e permissão verdadeira no banco) pode prosseguir
    if (user.role === 'admin' && user.permissions?.[permission] !== false) {
      next();
      return;
    }
    logAudit(
      user.username,
      'PERMISSAO_NEGADA',
      'auth',
      user.id,
      `Permissão '${permission}' negada em ${req.method} ${req.originalUrl}`,
    );
    res.status(403).json({ error: 'Permissão insuficiente para executar esta operação.' });
  };
}

/**
 * Middleware exclusivo do Painel do Gestor (ou Proprietário autenticado em 2FA).
 * Rejeita operadores e sessões inválidas.
 */
export function requireManagerAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const cookies = parseCookies(req.headers.cookie);
  const bearer = extractBearerToken(req);
  const managerCookie = cookies[MANAGER_COOKIE_NAME] || null;
  const ownerCookie = cookies[OWNER_COOKIE_NAME] || null;
  const opCookie = cookies[OPERATOR_COOKIE_NAME] || null;

  const candidate = bearer || managerCookie || ownerCookie;
  let resolved = resolveDbSessionFromToken(candidate);
  if (!resolved && !candidate && opCookie) {
    resolved = resolveDbSessionFromToken(opCookie);
  }

  if (!resolved) {
    res.status(401).json({ error: 'Sessão do gestor não autenticada ou expirada.' });
    return;
  }

  if (resolved.session.scope === 'operator' || resolved.user.role === 'operador') {
    logAudit(
      resolved.user.username,
      'TENTATIVA_OPERADOR_PAINEL_GESTOR',
      'auth',
      resolved.user.id,
      `Operador bloqueado ao acessar Painel do Gestor ${req.method} ${req.originalUrl}`,
    );
    res.status(403).json({ error: 'Acesso negado. Operadores não têm acesso ao Painel do Gestor.' });
    return;
  }

  if (resolved.session.scope === 'owner' && !resolved.session.twoFactorVerified) {
    res.status(403).json({ error: 'Sessão do proprietário sem confirmação de 2ª etapa.' });
    return;
  }

  req.authUser = resolved.user;
  req.authSessionId = resolved.session.id;
  req.authScope = resolved.session.scope;
  req.authTwoFactorVerified = resolved.session.twoFactorVerified;
  req.authTokenRaw = candidate || undefined;
  next();
}

/**
 * Middleware para rotas operacionais (Operador autenticado, Gestor ou Proprietário autenticado em 2FA).
 */
export function requireOperationalAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const cookies = parseCookies(req.headers.cookie);
  const bearer = extractBearerToken(req);
  const opCookie = cookies[OPERATOR_COOKIE_NAME] || null;
  const managerCookie = cookies[MANAGER_COOKIE_NAME] || null;
  const ownerCookie = cookies[OWNER_COOKIE_NAME] || null;

  const candidate = bearer || opCookie || managerCookie || ownerCookie;
  const resolved = resolveDbSessionFromToken(candidate);

  if (!resolved) {
    res.status(401).json({ error: 'Autenticação operacional necessária. Faça login no sistema.' });
    return;
  }

  // Se alguém passar cookie owner sem 2FA, bloqueia
  if (resolved.session.scope === 'owner' && !resolved.session.twoFactorVerified) {
    res.status(403).json({ error: 'Sessão administrativa incompleta.' });
    return;
  }

  req.authUser = resolved.user;
  req.authSessionId = resolved.session.id;
  req.authScope = resolved.session.scope;
  req.authTwoFactorVerified = resolved.session.twoFactorVerified;
  req.authTokenRaw = candidate || undefined;
  next();
}
