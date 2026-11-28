import 'dotenv/config';
import crypto from 'node:crypto';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  checkRateLimit,
  clearRateFailures,
  createSessionToken,
  decryptSecret,
  defaultPermissionsForRole,
  encryptSecret,
  extractBearerToken,
  generateTotpQrData,
  generateTotpSecret,
  getClientIp,
  getTokenTtlMs,
  hashToken,
  MANAGER_COOKIE_NAME,
  OPERATOR_COOKIE_NAME,
  OWNER_COOKIE_NAME,
  parseCookies,
  recordRateFailure,
  requireManagerAuth,
  requireOperationalAuth,
  requireOwnerAuth,
  requireOwnerPermission,
  resolveDbSessionFromToken,
  verifyPassword,
  verifyTotpCode,
  type AuthenticatedRequest,
} from './server/auth.ts';
import {
  checkoutBike,
  cleanupExpiredAuthRecords,
  consumeMfaChallenge,
  countAdminUsers,
  createBikeEntry,
  createManagerWithAccesses,
  createMfaChallenge,
  createSessionRecord,
  createUser,
  deleteAllBikesAdmin,
  deleteBikeAdmin,
  deleteManagerAndAccesses,
  deleteUser,
  enableUserGoogleAuth,
  enableUserTotp,
  exportBackup,
  getAdminStats,
  getAuditLogs,
  getBikeByIdOrSerial,
  getManagerBillingSummary,
  getManagerDetailsById,
  getMfaChallenge,
  getOwnerSaasOverview,
  getSettings,
  getUserByGoogleEmail,
  getUserSecurityById,
  getUserSecurityByUsername,
  incrementMfaChallengeAttempts,
  listActiveSessions,
  listAllManagerPayments,
  listBikes,
  listClients,
  listManagersWithDetails,
  listUsers,
  logAudit,
  recordManagerPayment,
  restoreBackup,
  revokeAllUserSessions,
  revokeSessionById,
  revokeSessionByTokenHash,
  sendManagerPaymentReminder,
  syncExclusiveOwnerAccount,
  toggleManagerBlocked,
  updateBikeAdmin,
  updateLastTotpStep,
  updateManagerWithAccesses,
  updateSettings,
  updateUser,
} from './server/db.ts';
import type { PaymentMethod, UserAccount, UserRole } from './src/types.ts';

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

// Conta Google única, exclusiva e imutável autorizada para a 2ª etapa do Dono
export const OWNER_AUTHORIZED_GOOGLE_EMAIL = 'pedalpoint.oficia@gmail.com';
const OWNER_EXCLUSIVE_LOGIN = (process.env.OWNER_EXCLUSIVE_LOGIN || 'pedalpoint.oficia@gmail.com').trim().toLowerCase();
const OWNER_EXCLUSIVE_PASSWORD = process.env.OWNER_EXCLUSIVE_PASSWORD || '#Senhasecreta2e';

function isValidOwnerExclusivePassword(provided: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(OWNER_EXCLUSIVE_PASSWORD, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

const RESTRICTED_HTML_PATHS = new Set([
  '/acesso-restrito',
  '/admin',
  '/administrador',
  '/dono',
  '/owner',
  '/painel-dono',
]);

function setAuthCookie(res: Response, name: string, token: string, ttlMs: number): void {
  res.cookie(name, token, {
    httpOnly: true,
    sameSite: 'strict', // Mais seguro que 'lax' — bloqueia envio cross-site em qualquer navegação
    secure: isProduction, // HTTPS obrigatório em produção
    path: '/',
    maxAge: ttlMs,
  });
}

function clearAuthCookie(res: Response, name: string): void {
  res.clearCookie(name, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
  });
}

function renderAccessDeniedHtml(username: string): string {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Acesso Negado (403) — PedalPoint</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #071746; color: #f8fafc; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px; }
    .card { max-width: 460px; width: 100%; background: #0f172a; border: 1px solid rgba(244,63,94,0.35); border-radius: 20px; padding: 32px; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.5); text-align: center; }
    .badge { display: inline-flex; padding: 6px 14px; border-radius: 999px; background: rgba(244,63,94,0.15); color: #fda4af; font-weight: 700; font-size: 12px; margin-bottom: 16px; border: 1px solid rgba(244,63,94,0.3); }
    h1 { margin: 0 0 12px; font-size: 24px; font-weight: 800; color: #ffffff; }
    p { margin: 0 0 20px; font-size: 14px; line-height: 1.6; color: #94a3b8; }
    .user { background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); border-radius: 10px; padding: 10px 14px; font-size: 13px; color: #cbd5e1; margin-bottom: 22px; }
    .btn { display: inline-block; background: #10b981; color: #052e16; font-weight: 700; text-decoration: none; padding: 12px 24px; border-radius: 12px; font-size: 14px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">HTTP 403 · ACESSO NEGADO</div>
    <h1>Área Restrita ao Proprietário</h1>
    <p>Sua sessão atual pertence ao perfil operacional e não possui permissão para acessar esta rota administrativa.</p>
    <div class="user">Sessão identificada: <strong>@${username.replace(/[<>&"]/g, '')}</strong> · Esta tentativa foi registrada no log de auditoria.</div>
    <a class="btn" href="/">Voltar ao Sistema Operacional</a>
  </div>
</body>
</html>`;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // ─── Remover cabeçalho X-Powered-By (não expor tecnologia do servidor) ───
  app.disable('x-powered-by');

  // ─── Cabeçalhos de Segurança HTTP (OWASP) ────────────────────────────────
  app.use((_req, res, next) => {
    // Proteção contra Clickjacking
    res.setHeader('X-Frame-Options', 'DENY');
    // Impede MIME-type sniffing
    res.setHeader('X-Content-Type-Options', 'nosniff');
    // Política de referência — não vaza URL de origem em cross-origin
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    // Restringe permissões de APIs do navegador
    res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(), microphone=(), payment=()');
    // Proteção contra ataques de abertura de janela cross-origin
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    // Restringe carregamento de recursos a mesma origem
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    // HSTS — força HTTPS em produção (1 ano)
    if (isProduction) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
    }
    // Content Security Policy
    const cspDirectives = [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'", // unsafe-eval necessário para Vite HMR
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "worker-src 'self' blob:",
      "manifest-src 'self'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "object-src 'none'",
    ].join('; ');
    res.setHeader('Content-Security-Policy', cspDirectives);
    next();
  });

  // ─── Proteção Anti-CSRF via cabeçalho customizado ────────────────────────
  // Requisições de mutação (POST/PUT/PATCH/DELETE) devem ter X-Requested-With
  // ou Origin compatível com a aplicação. Isso bloqueia requisições cross-site
  // simples enviadas por forms ou iframes maliciosos.
  const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
  app.use((req, res, next) => {
    if (!SAFE_METHODS.has(req.method)) {
      const origin = req.headers['origin'];
      const xRequested = req.headers['x-requested-with'];
      const appUrl = process.env.APP_URL || '';
      // Permite se tem X-Requested-With (axios/fetch customizado) OU origem válida
      const originOk = !origin || !appUrl || origin.startsWith(appUrl);
      if (!xRequested && !originOk) {
        res.status(403).json({ error: 'Requisição bloqueada: origem não autorizada.' });
        return;
      }
    }
    next();
  });

  // ─── Limite de Payload Granular (Anti-DoS) ────────────────────────────────
  // Rotas de foto/sync aceitam até 15MB; demais rotas aceitam apenas 100KB
  const LARGE_PAYLOAD_ROUTES = ['/api/bikes', '/api/sync', '/api/operator/bikes', '/api/manager/bikes'];
  app.use((req, res, next) => {
    const isLarge = LARGE_PAYLOAD_ROUTES.some(r => req.path.startsWith(r));
    const limit = isLarge ? '15mb' : '100kb';
    express.json({ limit })(req, res, next);
  });

  // Limpeza periódica de sessões e desafios expirados e sincronização da conta exclusiva do proprietário
  cleanupExpiredAuthRecords();
  syncExclusiveOwnerAccount(OWNER_EXCLUSIVE_LOGIN, OWNER_EXCLUSIVE_PASSWORD, OWNER_AUTHORIZED_GOOGLE_EMAIL);
  setInterval(() => {
    try {
      cleanupExpiredAuthRecords();
    } catch {
      // silencia erro de limpeza periódica
    }
  }, 60 * 60 * 1000);

  // ─── Health & Diagnóstico ──────────────────────────────────────────────────
  app.post('/api/client-error', (req, res) => {
    console.error('>>> [CLIENT_RUNTIME_ERROR]:', JSON.stringify(req.body, null, 2));
    res.json({ ok: true });
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'PedalPoint', timestamp: new Date().toISOString() });
  });

  function getOperationalManagerContext(req: AuthenticatedRequest) {
    if (req.authScope === 'owner') {
      return { isOwner: true, managerId: null as string | null, stationName: '', billing: null };
    }
    const managerId = req.authUser?.managerId ?? null;
    const billing = getManagerBillingSummary(managerId);
    const stationName = billing?.stationName || req.authUser?.stationName || '';
    return { isOwner: false, managerId, stationName, billing };
  }

  // ─── Endpoints Operacionais (Operador / Gestor / Proprietário 2FA) ──────────
  app.get('/api/settings', requireOperationalAuth, (_req, res) => {
    res.json(getSettings());
  });

  app.get('/api/bikes', requireOperationalAuth, (req: AuthenticatedRequest, res) => {
    const ctx = getOperationalManagerContext(req);
    if (ctx.isOwner) {
      res.json(listBikes());
      return;
    }
    res.json(ctx.managerId ? listBikes(ctx.managerId) : listBikes());
  });

  app.get('/api/bikes/:idOrSerial', requireOperationalAuth, (req: AuthenticatedRequest, res) => {
    const bike = getBikeByIdOrSerial(req.params.idOrSerial);
    if (!bike) {
      res.status(404).json({ error: 'Bicicleta não encontrada.' });
      return;
    }
    const ctx = getOperationalManagerContext(req);
    if (!ctx.isOwner && ctx.managerId && bike.managerId && bike.managerId !== ctx.managerId) {
      res.status(403).json({ error: 'Registro pertence a outro bicicletário.' });
      return;
    }
    res.json(bike);
  });

  app.post('/api/bikes', requireOperationalAuth, (req: AuthenticatedRequest, res) => {
    const ctx = getOperationalManagerContext(req);
    if (!ctx.isOwner && ctx.billing?.isSuspended) {
      logAudit(
        req.authUser?.username || 'operador',
        'ENTRADA_BLOQUEADA_INADIMPLENCIA',
        'bike',
        ctx.managerId,
        `Entrada bloqueada por suspensão/atraso de mensalidade (${ctx.billing.stationName})`,
      );
      res.status(403).json({
        error: 'Acesso suspenso por falta de pagamento. Fale com o administrador do PedalPoint.',
        code: 'SUBSCRIPTION_SUSPENDED',
        billing: ctx.billing,
      });
      return;
    }

    const { clientName, clientPhone, bikeModel, bikeColor, notes, photoData, paymentStatus, entryIso } =
      req.body ?? {};

    // Validação de tamanho máximo dos campos de texto (proteção contra DoS e injeção)
    const MAX_TEXT = 200;
    const MAX_PHONE = 30;
    if (typeof clientName === 'string' && clientName.length > MAX_TEXT) {
      res.status(400).json({ error: 'Nome do cliente muito longo.' });
      return;
    }
    if (typeof clientPhone === 'string' && clientPhone.length > MAX_PHONE) {
      res.status(400).json({ error: 'Telefone inválido.' });
      return;
    }
    if (typeof bikeModel === 'string' && bikeModel.length > MAX_TEXT) {
      res.status(400).json({ error: 'Modelo da bicicleta muito longo.' });
      return;
    }
    if (typeof bikeColor === 'string' && bikeColor.length > MAX_TEXT) {
      res.status(400).json({ error: 'Cor da bicicleta muito longa.' });
      return;
    }
    if (typeof notes === 'string' && notes.length > 500) {
      res.status(400).json({ error: 'Observações muito longas (máx. 500 caracteres).' });
      return;
    }
    // Valida que photoData é realmente uma imagem base64 válida
    if (photoData !== undefined && photoData !== null && typeof photoData === 'string') {
      if (!photoData.startsWith('data:image/')) {
        res.status(400).json({ error: 'Formato de imagem inválido.' });
        return;
      }
    }

    try {
      const actorName = req.authUser ? `${req.authUser.fullName} (@${req.authUser.username})` : 'Operador';
      const created = createBikeEntry({
        clientName: typeof clientName === 'string' ? clientName : '',
        clientPhone: typeof clientPhone === 'string' ? clientPhone : '',
        bikeModel: typeof bikeModel === 'string' ? bikeModel : '',
        bikeColor: typeof bikeColor === 'string' ? bikeColor : '',
        notes: typeof notes === 'string' ? notes : '',
        photoData: typeof photoData === 'string' ? photoData : null,
        paymentStatus: paymentStatus === 'Pendente' ? 'Pendente' : 'Pago',
        entryIso: typeof entryIso === 'string' ? entryIso : undefined,
        createdBy: actorName,
        managerId: ctx.managerId,
        stationName: ctx.stationName,
      });
      res.status(201).json(created);
    } catch (err) {
      console.error('Erro ao registrar entrada:', err);
      res.status(500).json({ error: 'Falha ao registrar entrada no banco de dados.' });
    }
  });

  app.post('/api/bikes/:idOrSerial/checkout', requireOperationalAuth, (req: AuthenticatedRequest, res) => {
    const existing = getBikeByIdOrSerial(req.params.idOrSerial);
    if (!existing) {
      res.status(404).json({ error: 'Registro não encontrado para saída.' });
      return;
    }
    const ctx = getOperationalManagerContext(req);
    if (!ctx.isOwner && ctx.managerId && existing.managerId && existing.managerId !== ctx.managerId) {
      res.status(403).json({ error: 'Registro pertence a outro bicicletário.' });
      return;
    }

    const actor = req.authUser ? `${req.authUser.fullName} (@${req.authUser.username})` : 'Operador';
    const markPaid = req.body?.markPaid !== false;
    const updated = checkoutBike(req.params.idOrSerial, actor, markPaid);
    res.json(updated);
  });

  app.post('/api/sync', requireOperationalAuth, (req: AuthenticatedRequest, res) => {
    const ctx = getOperationalManagerContext(req);
    const entries = Array.isArray(req.body?.entries) ? req.body.entries : [];
    const checkouts = Array.isArray(req.body?.checkouts) ? req.body.checkouts : [];
    if (!ctx.isOwner && ctx.billing?.isSuspended && entries.length > 0) {
      res.status(403).json({
        error: 'Acesso suspenso por falta de pagamento. Fale com o administrador do PedalPoint.',
        code: 'SUBSCRIPTION_SUSPENDED',
        billing: ctx.billing,
      });
      return;
    }

    const actor = req.authUser ? `${req.authUser.fullName} (@${req.authUser.username}) [Offline]` : 'Sincronização Offline';
    const syncedEntries = [];
    const syncedCheckouts = [];

    for (const item of entries) {
      if (item && typeof item === 'object') {
        try {
          const created = createBikeEntry({
            clientName: typeof item.clientName === 'string' ? item.clientName : '',
            clientPhone: typeof item.clientPhone === 'string' ? item.clientPhone : '',
            bikeModel: typeof item.bikeModel === 'string' ? item.bikeModel : '',
            bikeColor: typeof item.bikeColor === 'string' ? item.bikeColor : '',
            notes: String(item.notes || ''),
            photoData: typeof item.photoData === 'string' ? item.photoData : null,
            paymentStatus: item.paymentStatus === 'Pendente' ? 'Pendente' : 'Pago',
            entryIso: typeof item.entryIso === 'string' ? item.entryIso : undefined,
            createdBy: actor,
            managerId: ctx.managerId,
            stationName: ctx.stationName,
          });
          syncedEntries.push({ localId: item.localId, record: created });
        } catch (err) {
          console.error('Erro ao sincronizar entrada:', err);
        }
      }
    }

    for (const co of checkouts) {
      if (co && typeof co.idOrSerial === 'string') {
        const existing = getBikeByIdOrSerial(co.idOrSerial);
        if (existing && (ctx.isOwner || !ctx.managerId || !existing.managerId || existing.managerId === ctx.managerId)) {
          const updated = checkoutBike(co.idOrSerial, actor, co.markPaid !== false);
          if (updated) syncedCheckouts.push(updated);
        }
      }
    }

    res.json({
      syncedEntries,
      syncedCheckouts,
      bikes: ctx.isOwner ? listBikes() : (ctx.managerId ? listBikes(ctx.managerId) : listBikes()),
      settings: getSettings(),
      billing: ctx.billing,
    });
  });

  // ─── Autenticação Operacional (Exclusiva para Tela de Operador) ─────────────
  const handleOperatorLogin = (req: Request, res: Response) => {
    const { username, password } = req.body ?? {};
    if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
      res.status(400).json({ error: 'Informe o usuário e a senha do operador.' });
      return;
    }

    const cleanUser = username.trim().toLowerCase();
    const ip = getClientIp(req);
    const rateIp = checkRateLimit('op_ip', ip);
    const rateUser = checkRateLimit('op_user', `${ip}:${cleanUser}`);
    if (!rateIp.allowed || !rateUser.allowed) {
      const wait = Math.max(rateIp.retryAfterSeconds, rateUser.retryAfterSeconds);
      logAudit(cleanUser, 'BLOQUEIO_RATE_LIMIT_OPERADOR', 'auth', null, `Bloqueio por excesso de tentativas (IP ${ip})`);
      res.status(429).json({
        error: `Muitas tentativas de login. Aguarde ${Math.ceil(wait / 60)} minuto(s) e tente novamente.`,
      });
      return;
    }

    const found = getUserSecurityByUsername(cleanUser);
    if (!found || !found.user.active || !verifyPassword(password, found.passwordHash)) {
      recordRateFailure('op_ip', ip, 15);
      recordRateFailure('op_user', `${ip}:${cleanUser}`, 5);
      logAudit(cleanUser, 'TENTATIVA_LOGIN_OPERADOR_FALHA', 'auth', null, `Credenciais inválidas ou usuário inativo (IP ${ip})`);
      res.status(401).json({ error: 'Usuário ou senha de operador inválidos.' });
      return;
    }

    // Separação rigorosa: conta de proprietário/gestor não usa login operacional público
    if (found.user.role === 'admin' || found.user.role === 'gerente') {
      logAudit(found.user.username, 'TENTATIVA_ADMIN_LOGIN_OPERADOR', 'auth', found.user.id, `Conta administrativa bloqueada no login operacional público (IP ${ip})`);
      res.status(403).json({
        error: 'Esta conta é de gestão. Utilize o botão "Painel do Gestor" para entrar.',
      });
      return;
    }

    clearRateFailures('op_user', `${ip}:${cleanUser}`);
    const sessionId = crypto.randomUUID();
    const ttlMs = getTokenTtlMs('operator');
    const { token, expiresAt } = createSessionToken({
      sessionId,
      user: found.user,
      scope: 'operator',
      twoFactorVerified: false,
      ttlMs,
    });

    createSessionRecord({
      id: sessionId,
      tokenHash: hashToken(token),
      userId: found.user.id,
      scope: 'operator',
      twoFactorVerified: false,
      ip,
      userAgent: String(req.headers['user-agent'] || ''),
      expiresAt,
    });

    setAuthCookie(res, OPERATOR_COOKIE_NAME, token, ttlMs);
    logAudit(found.user.username, 'LOGIN_OPERADOR', 'auth', found.user.id, `Sessão operacional iniciada (IP ${ip})`);
    const billing = getManagerBillingSummary(found.user.managerId);
    res.json({
      token,
      user: found.user,
      scope: 'operator',
      twoFactorVerified: false,
      expiresAt,
      billing,
    });
  };

  app.post('/api/operator/login', handleOperatorLogin);

  // Legado /api/auth/login nunca concede sessão de proprietário apenas com senha!
  app.post('/api/auth/login', handleOperatorLogin);

  app.get('/api/operator/me', requireOperationalAuth, (req: AuthenticatedRequest, res) => {
    const billing = getManagerBillingSummary(req.authUser?.managerId);
    res.json({
      user: req.authUser,
      scope: req.authScope,
      twoFactorVerified: Boolean(req.authTwoFactorVerified),
      billing,
    });
  });

  app.post('/api/operator/logout', (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    const token = extractBearerToken(req) || cookies[OPERATOR_COOKIE_NAME] || null;
    if (token) {
      const resolved = resolveDbSessionFromToken(token);
      if (resolved) {
        logAudit(resolved.user.username, 'LOGOUT_OPERADOR', 'auth', resolved.user.id, 'Sessão operacional encerrada');
      }
      revokeSessionByTokenHash(hashToken(token));
    }
    clearAuthCookie(res, OPERATOR_COOKIE_NAME);
    res.json({ ok: true });
  });

  // ─── Login do Painel do Gestor (Credenciais cadastradas pelo Dono) ─────────
  app.post('/api/admin/login', (req: Request, res: Response) => {
    const { username, password } = req.body ?? {};
    if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
      res.status(400).json({ error: 'Informe o usuário e a senha do Painel do Gestor.' });
      return;
    }

    const cleanUser = username.trim().toLowerCase();
    const ip = getClientIp(req);
    const rateIp = checkRateLimit('admin_login_ip', ip);
    const rateUser = checkRateLimit('admin_login_user', `${ip}:${cleanUser}`);
    if (!rateIp.allowed || !rateUser.allowed) {
      const wait = Math.max(rateIp.retryAfterSeconds, rateUser.retryAfterSeconds);
      logAudit(cleanUser, 'BLOQUEIO_RATE_LIMIT_ADMIN', 'auth', null, `Bloqueio por excesso de tentativas no login do gestor (IP ${ip})`);
      res.status(429).json({
        error: `Muitas tentativas de login. Aguarde ${Math.ceil(wait / 60)} minuto(s) e tente novamente.`,
      });
      return;
    }

    if (cleanUser === OWNER_EXCLUSIVE_LOGIN) {
      res.status(403).json({
        error: 'A conta exclusiva do Proprietário deve acessar pela Área Restrita (/acesso-restrito).',
      });
      return;
    }

    const securityRecord = getUserSecurityByUsername(cleanUser);
    if (!securityRecord || !securityRecord.user.active || !verifyPassword(password, securityRecord.passwordHash)) {
      recordRateFailure('admin_login_ip', ip, 15);
      recordRateFailure('admin_login_user', `${ip}:${cleanUser}`, 5);
      logAudit(cleanUser, 'TENTATIVA_LOGIN_GESTOR_FALHA', 'auth', null, `Credenciais inválidas no Painel do Gestor (IP ${ip})`);
      res.status(401).json({ error: 'Usuário ou senha do gestor incorretos.' });
      return;
    }

    // Apenas contas de gestão cadastradas pelo dono
    if (securityRecord.user.role !== 'admin' && securityRecord.user.role !== 'gerente') {
      recordRateFailure('admin_login_user', `${ip}:${cleanUser}`, 5);
      logAudit(
        securityRecord.user.username,
        'ACESSO_GESTOR_NEGADO_ROLE_INVALIDA',
        'auth',
        securityRecord.user.id,
        `Tentativa de acesso ao Painel do Gestor com perfil '${securityRecord.user.role}' (IP ${ip})`,
      );
      res.status(403).json({
        error: 'Esta conta é operacional. Para acessar o sistema operacional, utilize o botão "Acesso do Operador".',
      });
      return;
    }

    clearRateFailures('admin_login_user', `${ip}:${cleanUser}`);
    const sessionId = crypto.randomUUID();
    const ttlMs = getTokenTtlMs('owner');
    const { token, expiresAt } = createSessionToken({
      sessionId,
      user: securityRecord.user,
      scope: 'manager',
      twoFactorVerified: false,
      ttlMs,
    });

    createSessionRecord({
      id: sessionId,
      tokenHash: hashToken(token),
      userId: securityRecord.user.id,
      scope: 'manager',
      twoFactorVerified: false,
      ip,
      userAgent: String(req.headers['user-agent'] || ''),
      expiresAt,
    });

    setAuthCookie(res, MANAGER_COOKIE_NAME, token, ttlMs);
    const billing = getManagerBillingSummary(securityRecord.user.managerId);
    logAudit(
      securityRecord.user.username,
      'LOGIN_PAINEL_GESTOR',
      'auth',
      securityRecord.user.id,
      `Sessão do Painel do Gestor iniciada por @${securityRecord.user.username} (${billing?.stationName || 'Bicicletário'}, IP ${ip})`,
    );

    res.json({
      token,
      user: securityRecord.user,
      scope: 'manager',
      twoFactorVerified: false,
      billing,
      expiresAt,
    });
  });

  // ─── Endpoints do Painel do Gestor (Escopo isolado ao seu Bicicletário) ────
  app.get('/api/manager/session', requireManagerAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const details = user.managerId ? getManagerDetailsById(user.managerId) : null;
    const billing = user.managerId ? getManagerBillingSummary(user.managerId) : null;
    const bikes = user.managerId ? listBikes(user.managerId) : listBikes();
    const stats = getAdminStats(user.managerId);
    res.json({
      authenticated: true,
      user,
      scope: req.authScope,
      billing,
      manager: details,
      operatorUser: details?.operatorUser ?? null,
      stats,
      bikes,
      settings: getSettings(),
    });
  });

  app.post('/api/manager/logout', (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    const token = extractBearerToken(req) || cookies[MANAGER_COOKIE_NAME] || null;
    if (token) {
      const resolved = resolveDbSessionFromToken(token);
      if (resolved) {
        logAudit(resolved.user.username, 'LOGOUT_PAINEL_GESTOR', 'auth', resolved.user.id, 'Sessão do Painel do Gestor encerrada');
      }
      revokeSessionByTokenHash(hashToken(token));
    }
    clearAuthCookie(res, MANAGER_COOKIE_NAME);
    res.json({ ok: true });
  });

  app.put('/api/manager/bikes/:id', requireManagerAuth, (req: AuthenticatedRequest, res) => {
    const existing = getBikeByIdOrSerial(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Registro não encontrado.' });
      return;
    }
    if (req.authScope !== 'owner' && req.authUser?.managerId && existing.managerId && existing.managerId !== req.authUser.managerId) {
      res.status(403).json({ error: 'Registro pertence a outro bicicletário.' });
      return;
    }
    const updated = updateBikeAdmin(req.params.id, req.body ?? {}, req.authUser!.username);
    res.json(updated);
  });

  app.post('/api/manager/bikes/:idOrSerial/checkout', requireManagerAuth, (req: AuthenticatedRequest, res) => {
    const existing = getBikeByIdOrSerial(req.params.idOrSerial);
    if (!existing) {
      res.status(404).json({ error: 'Registro não encontrado.' });
      return;
    }
    if (req.authScope !== 'owner' && req.authUser?.managerId && existing.managerId && existing.managerId !== req.authUser.managerId) {
      res.status(403).json({ error: 'Registro pertence a outro bicicletário.' });
      return;
    }
    const updated = checkoutBike(req.params.idOrSerial, `${req.authUser!.fullName} (@${req.authUser!.username})`, req.body?.markPaid !== false);
    res.json(updated);
  });

  app.delete('/api/manager/bikes', requireManagerAuth, (req: AuthenticatedRequest, res) => {
    const deletedCount = deleteAllBikesAdmin(req.authUser!.username);
    res.json({ ok: true, deletedCount });
  });

  app.delete('/api/manager/bikes/:id', requireManagerAuth, (req: AuthenticatedRequest, res) => {
    const existing = getBikeByIdOrSerial(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Registro não encontrado.' });
      return;
    }
    if (req.authScope !== 'owner' && req.authUser?.managerId && existing.managerId && existing.managerId !== req.authUser.managerId) {
      res.status(403).json({ error: 'Registro pertence a outro bicicletário.' });
      return;
    }
    deleteBikeAdmin(req.params.id, req.authUser!.username);
    res.json({ ok: true });
  });

  app.put('/api/manager/settings', requireManagerAuth, (req: AuthenticatedRequest, res) => {
    if (!req.authUser?.permissions?.editPricing && req.authUser?.role !== 'admin') {
      res.status(403).json({ error: 'Sem permissão para alterar tarifas.' });
      return;
    }
    try {
      const updated = updateSettings(req.body ?? {}, req.authUser.username);
      res.json(updated);
    } catch {
      res.status(400).json({ error: 'Erro ao atualizar configurações.' });
    }
  });

  // ─── Autenticação Exclusiva do Proprietário (2 Etapas + TOTP) ──────────────
  app.get('/api/owner/session', (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    const bearer = extractBearerToken(req);
    const ownerToken = bearer || cookies[OWNER_COOKIE_NAME] || null;
    const ownerResolved = resolveDbSessionFromToken(ownerToken);

    if (ownerResolved && ownerResolved.session.scope === 'owner' && ownerResolved.session.twoFactorVerified && ownerResolved.user.role === 'admin') {
      res.json({
        authenticated: true,
        operatorBlocked: false,
        user: ownerResolved.user,
        scope: 'owner',
        twoFactorVerified: true,
        expiresAt: ownerResolved.session.expiresAt,
      });
      return;
    }

    // Se existe sessão de operador tentando verificar a área do dono, nega e audita
    const opToken = cookies[OPERATOR_COOKIE_NAME] || (ownerResolved && ownerResolved.session.scope === 'operator' ? bearer : null);
    const opResolved = resolveDbSessionFromToken(opToken);
    if (opResolved && (opResolved.session.scope === 'operator' || opResolved.user.role !== 'admin')) {
      logAudit(
        opResolved.user.username,
        'TENTATIVA_ACESSO_ROTA_RESTRITA',
        'auth',
        opResolved.user.id,
        `Operador bloqueado ao acessar verificação da área restrita (IP ${getClientIp(req)})`,
      );
      res.status(403).json({
        authenticated: false,
        operatorBlocked: true,
        error: 'Acesso negado. Operadores não podem acessar o painel do proprietário.',
      });
      return;
    }

    const envPasswordSet = Boolean(process.env.ADMIN_INITIAL_PASSWORD && process.env.ADMIN_INITIAL_PASSWORD.trim());
    const hasAdmins = countAdminUsers() > 0;
    res.json({
      authenticated: false,
      operatorBlocked: false,
      needsSetup: !hasAdmins && !envPasswordSet,
    });
  });

  app.get('/api/auth/status', (_req, res) => {
    const envPasswordSet = Boolean(process.env.ADMIN_INITIAL_PASSWORD && process.env.ADMIN_INITIAL_PASSWORD.trim());
    const hasAdmins = countAdminUsers() > 0;
    res.json({
      needsSetup: !hasAdmins && !envPasswordSet,
      envConfigured: envPasswordSet,
    });
  });

  // Setup inicial do primeiro dono (caso banco vazio) -> ainda assim exige configurar 2FA antes de liberar o painel!
  app.post('/api/owner/setup', async (req, res) => {
    const envPasswordSet = Boolean(process.env.ADMIN_INITIAL_PASSWORD && process.env.ADMIN_INITIAL_PASSWORD.trim());
    if (envPasswordSet || countAdminUsers() > 0) {
      res.status(403).json({ error: 'Proprietário inicial já configurado.' });
      return;
    }
    const { username, fullName, password } = req.body ?? {};
    if (typeof username !== 'string' || username.trim().length < 3) {
      res.status(400).json({ error: 'Usuário deve ter pelo menos 3 caracteres.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'A senha deve ter pelo menos 6 caracteres.' });
      return;
    }
    try {
      const adminUser = createUser(
        {
          username: username.trim().toLowerCase(),
          fullName: typeof fullName === 'string' && fullName.trim() ? fullName.trim() : 'Proprietário PedalPoint',
          password,
          role: 'admin',
          permissions: defaultPermissionsForRole('admin'),
        },
        username.trim(),
      );
      logAudit(adminUser.username, 'CONFIGURACAO_PROPRIETARIO_INICIAL', 'user', adminUser.id, 'Primeiro proprietário criado; aguardando cadastrar Conta Google');

      const challenge = createMfaChallenge({
        userId: adminUser.id,
        pendingSecretEnc: null,
        ip: getClientIp(req),
      });

      res.status(201).json({
        step: 'google_setup_required',
        challengeId: challenge.id,
        accountName: adminUser.username,
        fullName: adminUser.fullName,
        expiresAt: challenge.expiresAt,
      });
    } catch (err) {
      console.error('Erro no setup inicial:', err);
      res.status(400).json({ error: 'Não foi possível criar o proprietário.' });
    }
  });

  // ETAPA 1 DO PROPRIETÁRIO: Valida login e senha (NÃO concede sessão administrativa!)
  app.post('/api/owner/login-step1', async (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    const opCookie = cookies[OPERATOR_COOKIE_NAME] || null;
    const opResolved = resolveDbSessionFromToken(opCookie);
    if (opResolved && opResolved.session.scope === 'operator') {
      logAudit(
        opResolved.user.username,
        'TENTATIVA_OPERADOR_LOGIN_DONO',
        'auth',
        opResolved.user.id,
        `Sessão de operador bloqueada ao tentar login de proprietário (IP ${getClientIp(req)})`,
      );
      res.status(403).json({
        error: 'Acesso negado. Encerre a sessão do operador primeiro — operadores não têm acesso administrativo.',
      });
      return;
    }

    const { username, password } = req.body ?? {};
    if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
      res.status(400).json({ error: 'Informe o usuário e a senha exclusivos do proprietário.' });
      return;
    }

    const cleanUser = username.trim().toLowerCase();
    const ip = getClientIp(req);
    const rateIp = checkRateLimit('owner_step1_ip', ip);
    const rateUser = checkRateLimit('owner_step1_user', `${ip}:${cleanUser}`);
    if (!rateIp.allowed || !rateUser.allowed) {
      const wait = Math.max(rateIp.retryAfterSeconds, rateUser.retryAfterSeconds);
      logAudit(cleanUser, 'BLOQUEIO_RATE_LIMIT_DONO', 'auth', null, `Bloqueio na Etapa 1 do proprietário (IP ${ip})`);
      res.status(429).json({
        error: `Muitas tentativas inválidas. Aguarde ${Math.ceil(wait / 60)} minuto(s) para tentar novamente.`,
      });
      return;
    }

    // Acesso exclusivo do proprietário: aceita estritamente o login e senha oficiais configurados
    if (cleanUser !== OWNER_EXCLUSIVE_LOGIN || !isValidOwnerExclusivePassword(password)) {
      recordRateFailure('owner_step1_ip', ip, 10);
      recordRateFailure('owner_step1_user', `${ip}:${cleanUser}`, 5);
      logAudit(cleanUser, 'TENTATIVA_LOGIN_DONO_FALHA', 'auth', null, `Falha na Etapa 1 do proprietário (IP ${ip})`);
      res.status(401).json({ error: 'Login ou senha do proprietário inválidos.' });
      return;
    }

    const securityRecord = syncExclusiveOwnerAccount(
      OWNER_EXCLUSIVE_LOGIN,
      OWNER_EXCLUSIVE_PASSWORD,
      OWNER_AUTHORIZED_GOOGLE_EMAIL,
    );

    if (!securityRecord || !securityRecord.user.active || securityRecord.user.role !== 'admin') {
      res.status(401).json({ error: 'Login ou senha do proprietário inválidos.' });
      return;
    }

    clearRateFailures('owner_step1_ip', ip);
    clearRateFailures('owner_step1_user', `${ip}:${cleanUser}`);

    // Cria o desafio MFA para a 2ª etapa
    const challenge = createMfaChallenge({
      userId: securityRecord.user.id,
      pendingSecretEnc: null,
      ip,
    });

    // Garante que a conta administrativa utilize estritamente o e-mail oficial do dono
    if (securityRecord.user.googleEmail !== OWNER_AUTHORIZED_GOOGLE_EMAIL) {
      enableUserGoogleAuth(securityRecord.user.id, OWNER_AUTHORIZED_GOOGLE_EMAIL);
    }

    logAudit(
      securityRecord.user.username,
      'DONO_ETAPA1_APROVADA',
      'auth',
      securityRecord.user.id,
      `Etapa 1 aprovada; aguardando confirmação da Conta Google oficial ${OWNER_AUTHORIZED_GOOGLE_EMAIL} (IP ${ip})`,
    );

    res.json({
      step: 'google_auth_required',
      challengeId: challenge.id,
      googleEmail: OWNER_AUTHORIZED_GOOGLE_EMAIL,
      accountName: securityRecord.user.username,
      fullName: securityRecord.user.fullName,
      expiresAt: challenge.expiresAt,
    });
  });

  // Função auxiliar para finalizar emissão de sessão definitiva do proprietário após 2FA
  function issueFinalOwnerSession(req: Request, res: Response, user: UserAccount) {
    const ip = getClientIp(req);
    const sessionId = crypto.randomUUID();
    const ttlMs = getTokenTtlMs('owner');
    const { token, expiresAt } = createSessionToken({
      sessionId,
      user,
      scope: 'owner',
      twoFactorVerified: true,
      ttlMs,
    });

    createSessionRecord({
      id: sessionId,
      tokenHash: hashToken(token),
      userId: user.id,
      scope: 'owner',
      twoFactorVerified: true,
      ip,
      userAgent: String(req.headers['user-agent'] || ''),
      expiresAt,
    });

    setAuthCookie(res, OWNER_COOKIE_NAME, token, ttlMs);
    return {
      token,
      user,
      scope: 'owner' as const,
      twoFactorVerified: true,
      expiresAt,
    };
  }

  // ETAPA 2A (GOOGLE): Confirmar primeiro cadastro de Conta Google e liberar painel
  app.post('/api/owner/google/setup-confirm', (req, res) => {
    const { challengeId, googleEmail } = req.body ?? {};
    if (typeof challengeId !== 'string' || !challengeId.trim() || typeof googleEmail !== 'string') {
      res.status(400).json({ error: 'Informe a Conta Google para vinculação.' });
      return;
    }

    const cleanEmail = googleEmail.trim().toLowerCase();
    if (cleanEmail !== OWNER_AUTHORIZED_GOOGLE_EMAIL) {
      logAudit(
        'sistema',
        'TENTATIVA_CADASTRO_GOOGLE_NAO_AUTORIZADO',
        'auth',
        null,
        `Tentativa de vincular e-mail não autorizado '${cleanEmail}' bloqueada`,
      );
      res.status(403).json({
        error: `Acesso negado: apenas a Conta Google oficial do dono (${OWNER_AUTHORIZED_GOOGLE_EMAIL}) tem permissão de acesso.`,
      });
      return;
    }

    const ip = getClientIp(req);
    const challenge = getMfaChallenge(challengeId.trim());
    if (!challenge || challenge.consumedAt) {
      res.status(401).json({ error: 'Desafio de vinculação inválido ou já utilizado. Refaça o login.' });
      return;
    }
    if (new Date(challenge.expiresAt).getTime() <= Date.now()) {
      consumeMfaChallenge(challenge.id);
      res.status(401).json({ error: 'Tempo limite expirado. Faça login novamente.' });
      return;
    }

    const securityRecord = getUserSecurityById(challenge.userId);
    if (!securityRecord || !securityRecord.user.active || securityRecord.user.role !== 'admin') {
      res.status(403).json({ error: 'Usuário não autorizado.' });
      return;
    }

    enableUserGoogleAuth(securityRecord.user.id, OWNER_AUTHORIZED_GOOGLE_EMAIL);
    consumeMfaChallenge(challenge.id);
    clearRateFailures('owner_google_ip', ip);

    const updatedRecord = getUserSecurityById(securityRecord.user.id)!;
    logAudit(
      updatedRecord.user.username,
      'CONTA_GOOGLE_VINCULADA',
      'auth',
      updatedRecord.user.id,
      `Conta Google oficial ${OWNER_AUTHORIZED_GOOGLE_EMAIL} confirmada para a 2ª etapa (IP ${ip})`,
    );

    const sessionPayload = issueFinalOwnerSession(req, res, updatedRecord.user);
    res.json(sessionPayload);
  });

  // ETAPA 2B (GOOGLE): Validar Conta Google cadastrada pelo dono e liberar painel
  app.post('/api/owner/google/verify', (req, res) => {
    const { challengeId, googleEmail } = req.body ?? {};
    if (typeof challengeId !== 'string' || !challengeId.trim()) {
      res.status(400).json({ error: 'Desafio de autenticação inválido.' });
      return;
    }

    const ip = getClientIp(req);
    const challenge = getMfaChallenge(challengeId.trim());
    if (!challenge || challenge.consumedAt) {
      res.status(401).json({ error: 'Sessão de autenticação expirada ou inválida. Refaça a Etapa 1.' });
      return;
    }
    if (new Date(challenge.expiresAt).getTime() <= Date.now()) {
      consumeMfaChallenge(challenge.id);
      res.status(401).json({ error: 'O tempo limite da segunda etapa expirou. Refaça a Etapa 1.' });
      return;
    }
    if (challenge.attempts >= 5) {
      consumeMfaChallenge(challenge.id);
      res.status(429).json({ error: 'Muitas tentativas incorretas. Refaça a Etapa 1.' });
      return;
    }

    const securityRecord = getUserSecurityById(challenge.userId);
    if (!securityRecord || !securityRecord.user.active || securityRecord.user.role !== 'admin') {
      res.status(403).json({ error: 'Conta administrativa não encontrada.' });
      return;
    }

    const providedEmail = typeof googleEmail === 'string' ? googleEmail.trim().toLowerCase() : '';

    // Validação estrita: somente pedalpoint.oficia@gmail.com é aceito
    if (providedEmail && providedEmail !== OWNER_AUTHORIZED_GOOGLE_EMAIL) {
      const attempts = incrementMfaChallengeAttempts(challenge.id);
      recordRateFailure('owner_google_ip', ip, 10);
      logAudit(
        securityRecord.user.username,
        'BLOQUEIO_EMAIL_GOOGLE_NAO_AUTORIZADO',
        'auth',
        securityRecord.user.id,
        `Tentativa de acesso com e-mail não autorizado '${providedEmail}' (tentativa ${attempts}/5, IP ${ip})`,
      );
      if (attempts >= 5) {
        consumeMfaChallenge(challenge.id);
        res.status(429).json({ error: 'Limite de tentativas excedido. Refaça a Etapa 1.' });
        return;
      }
      res.status(403).json({
        error: `Acesso negado: apenas a Conta Google oficial do dono (${OWNER_AUTHORIZED_GOOGLE_EMAIL}) tem permissão de acesso.`,
      });
      return;
    }

    consumeMfaChallenge(challenge.id);
    clearRateFailures('owner_google_ip', ip);

    logAudit(
      securityRecord.user.username,
      'LOGIN_DONO_GOOGLE_SUCESSO',
      'auth',
      securityRecord.user.id,
      `Acesso completo liberado após confirmação com a Conta Google oficial ${OWNER_AUTHORIZED_GOOGLE_EMAIL} (IP ${ip})`,
    );

    const sessionPayload = issueFinalOwnerSession(req, res, securityRecord.user);
    res.json(sessionPayload);
  });

  // Login Direto com a Conta Google Oficial do Dono (pedalpoint.oficia@gmail.com)
  app.post('/api/owner/google/direct-login', (req: Request, res: Response) => {
    const { googleEmail } = req.body ?? {};
    const ip = getClientIp(req);
    const rateIp = checkRateLimit('owner_google_direct_ip', ip);
    if (!rateIp.allowed) {
      res.status(429).json({
        error: `Muitas tentativas. Aguarde ${Math.ceil(rateIp.retryAfterSeconds / 60)} minuto(s).`,
      });
      return;
    }

    const cleanEmail = typeof googleEmail === 'string' && googleEmail.trim()
      ? googleEmail.trim().toLowerCase()
      : OWNER_AUTHORIZED_GOOGLE_EMAIL;

    if (cleanEmail !== OWNER_AUTHORIZED_GOOGLE_EMAIL) {
      logAudit(
        'sistema',
        'BLOQUEIO_LOGIN_GOOGLE_NAO_AUTORIZADO',
        'auth',
        null,
        `Tentativa de login com e-mail não autorizado '${cleanEmail}' bloqueada (IP ${ip})`,
      );
      res.status(403).json({
        error: `Acesso negado: apenas a Conta Google oficial do dono (${OWNER_AUTHORIZED_GOOGLE_EMAIL}) tem permissão de acesso.`,
      });
      return;
    }

    let adminUser = getUserByGoogleEmail(OWNER_AUTHORIZED_GOOGLE_EMAIL);
    if (!adminUser) {
      adminUser = syncExclusiveOwnerAccount(
        OWNER_EXCLUSIVE_LOGIN,
        OWNER_EXCLUSIVE_PASSWORD,
        OWNER_AUTHORIZED_GOOGLE_EMAIL,
      ).user;
    }

    if (!adminUser || !adminUser.active || adminUser.role !== 'admin') {
      res.status(403).json({ error: 'Conta administrativa do proprietário não encontrada ou inativa.' });
      return;
    }

    logAudit(
      adminUser.username,
      'LOGIN_DONO_GOOGLE_DIRETO_SUCESSO',
      'auth',
      adminUser.id,
      `Acesso liberado com sucesso via Conta Google oficial ${OWNER_AUTHORIZED_GOOGLE_EMAIL} (IP ${ip})`,
    );

    const sessionPayload = issueFinalOwnerSession(req, res, adminUser);
    res.json(sessionPayload);
  });

  // ETAPA 2A: Confirmar primeira vinculação TOTP e liberar painel
  app.post('/api/owner/totp/setup-confirm', (req, res) => {
    const { challengeId, code } = req.body ?? {};
    if (typeof challengeId !== 'string' || !challengeId.trim() || typeof code !== 'string') {
      res.status(400).json({ error: 'Informe o desafio e o código de 6 dígitos do aplicativo autenticador.' });
      return;
    }

    const ip = getClientIp(req);
    const rateIp = checkRateLimit('owner_totp_ip', ip);
    if (!rateIp.allowed) {
      res.status(429).json({
        error: `Muitas tentativas incorretas de código. Aguarde ${Math.ceil(rateIp.retryAfterSeconds / 60)} minuto(s).`,
      });
      return;
    }

    const challenge = getMfaChallenge(challengeId.trim());
    if (!challenge || challenge.consumedAt || !challenge.pendingSecretEnc) {
      res.status(401).json({ error: 'Desafio de vinculação inválido ou já utilizado. Refaça o login.' });
      return;
    }
    if (new Date(challenge.expiresAt).getTime() <= Date.now()) {
      consumeMfaChallenge(challenge.id);
      res.status(401).json({ error: 'Tempo limite para vinculação expirado. Faça login novamente.' });
      return;
    }
    if (challenge.attempts >= 5) {
      consumeMfaChallenge(challenge.id);
      res.status(429).json({ error: 'Limite de tentativas excedido neste desafio. Refaça a Etapa 1.' });
      return;
    }

    const securityRecord = getUserSecurityById(challenge.userId);
    if (!securityRecord || !securityRecord.user.active || securityRecord.user.role !== 'admin') {
      res.status(403).json({ error: 'Usuário não autorizado.' });
      return;
    }

    let secret: string;
    try {
      secret = decryptSecret(challenge.pendingSecretEnc);
    } catch {
      res.status(500).json({ error: 'Falha ao validar segredo de segurança.' });
      return;
    }

    const verification = verifyTotpCode(code, secret);
    if (!verification.valid) {
      const attempts = incrementMfaChallengeAttempts(challenge.id);
      recordRateFailure('owner_totp_ip', ip, 10);
      logAudit(securityRecord.user.username, 'TENTATIVA_2FA_VINCULO_FALHA', 'auth', securityRecord.user.id, `Código TOTP inválido na vinculação (tentativa ${attempts}/5, IP ${ip})`);
      if (attempts >= 5) {
        consumeMfaChallenge(challenge.id);
        res.status(429).json({ error: 'Limite de tentativas excedido. Refaça a Etapa 1 para gerar novo código.' });
        return;
      }
      res.status(401).json({ error: `Código de autenticação inválido (${5 - attempts} tentativa(s) restante(s)).` });
      return;
    }

    enableUserTotp(securityRecord.user.id, challenge.pendingSecretEnc, verification.timeStep);
    consumeMfaChallenge(challenge.id);
    clearRateFailures('owner_totp_ip', ip);

    const updatedRecord = getUserSecurityById(securityRecord.user.id)!;
    logAudit(updatedRecord.user.username, 'VINCULO_2FA_ATIVADO', 'auth', updatedRecord.user.id, `Autenticador TOTP vinculado e login concluído (IP ${ip})`);
    const sessionPayload = issueFinalOwnerSession(req, res, updatedRecord.user);
    res.json(sessionPayload);
  });

  // ETAPA 2B: Validar código TOTP de uso único e concluir login do proprietário
  app.post('/api/owner/login-step2', (req, res) => {
    const { challengeId, code } = req.body ?? {};
    if (typeof challengeId !== 'string' || !challengeId.trim() || typeof code !== 'string') {
      res.status(400).json({ error: 'Informe o código de 6 dígitos do aplicativo autenticador.' });
      return;
    }

    const ip = getClientIp(req);
    const rateIp = checkRateLimit('owner_totp_ip', ip);
    if (!rateIp.allowed) {
      res.status(429).json({
        error: `Muitas tentativas incorretas de código 2FA. Aguarde ${Math.ceil(rateIp.retryAfterSeconds / 60)} minuto(s).`,
      });
      return;
    }

    const challenge = getMfaChallenge(challengeId.trim());
    if (!challenge || challenge.consumedAt || challenge.pendingSecretEnc) {
      res.status(401).json({ error: 'Sessão de autenticação expirada ou inválida. Refaça a Etapa 1.' });
      return;
    }
    if (new Date(challenge.expiresAt).getTime() <= Date.now()) {
      consumeMfaChallenge(challenge.id);
      res.status(401).json({ error: 'O tempo limite da segunda etapa expirou. Refaça a Etapa 1.' });
      return;
    }
    if (challenge.attempts >= 5) {
      consumeMfaChallenge(challenge.id);
      res.status(429).json({ error: 'Muitas tentativas incorretas. Refaça a Etapa 1.' });
      return;
    }

    const securityRecord = getUserSecurityById(challenge.userId);
    if (
      !securityRecord ||
      !securityRecord.user.active ||
      securityRecord.user.role !== 'admin' ||
      !securityRecord.totpEnabled ||
      !securityRecord.totpSecretEnc
    ) {
      res.status(403).json({ error: 'Conta administrativa sem segundo fator ativo.' });
      return;
    }

    const rateUser = checkRateLimit('owner_totp_user', securityRecord.user.id);
    if (!rateUser.allowed) {
      res.status(429).json({
        error: `Verificação bloqueada temporariamente por tentativas repetidas. Aguarde ${Math.ceil(rateUser.retryAfterSeconds / 60)} minuto(s).`,
      });
      return;
    }

    let secret: string;
    try {
      secret = decryptSecret(securityRecord.totpSecretEnc);
    } catch {
      res.status(500).json({ error: 'Erro interno na leitura da chave 2FA.' });
      return;
    }

    const verification = verifyTotpCode(code, secret);
    if (!verification.valid) {
      const attempts = incrementMfaChallengeAttempts(challenge.id);
      recordRateFailure('owner_totp_ip', ip, 10);
      recordRateFailure('owner_totp_user', securityRecord.user.id, 5);
      logAudit(
        securityRecord.user.username,
        'TENTATIVA_2FA_FALHA',
        'auth',
        securityRecord.user.id,
        `Código TOTP inválido (tentativa ${attempts}/5, IP ${ip})`,
      );
      if (attempts >= 5) {
        consumeMfaChallenge(challenge.id);
        res.status(429).json({ error: 'Limite de tentativas excedido neste desafio. Refaça a Etapa 1.' });
        return;
      }
      res.status(401).json({ error: `Código de segurança inválido (${5 - attempts} tentativa(s) restante(s)).` });
      return;
    }

    // Proteção de código de uso único (Anti-Replay na mesma janela de tempo)
    if (
      securityRecord.lastTotpStep !== null &&
      verification.timeStep !== undefined &&
      verification.timeStep <= securityRecord.lastTotpStep
    ) {
      logAudit(
        securityRecord.user.username,
        'TENTATIVA_REUSO_CODIGO_2FA',
        'auth',
        securityRecord.user.id,
        `Reutilização de código TOTP bloqueada (step=${verification.timeStep}, IP ${ip})`,
      );
      res.status(401).json({
        error: 'Este código de uso único já foi utilizado. Aguarde o próximo código no aplicativo autenticador.',
      });
      return;
    }

    if (verification.timeStep !== undefined) {
      updateLastTotpStep(securityRecord.user.id, verification.timeStep);
    }
    consumeMfaChallenge(challenge.id);
    clearRateFailures('owner_totp_ip', ip);
    clearRateFailures('owner_totp_user', securityRecord.user.id);

    logAudit(
      securityRecord.user.username,
      'LOGIN_DONO_2FA_SUCESSO',
      'auth',
      securityRecord.user.id,
      `Acesso completo liberado após verificação em 2 etapas (IP ${ip})`,
    );

    const sessionPayload = issueFinalOwnerSession(req, res, securityRecord.user);
    res.json(sessionPayload);
  });

  // Logout do Proprietário -> invalida sessão no SQLite e remove cookie
  app.post('/api/owner/logout', (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    const token = extractBearerToken(req) || cookies[OWNER_COOKIE_NAME] || null;
    if (token) {
      const resolved = resolveDbSessionFromToken(token);
      if (resolved) {
        logAudit(resolved.user.username, 'LOGOUT_DONO', 'auth', resolved.user.id, 'Sessão administrativa encerrada e revogada');
      }
      revokeSessionByTokenHash(hashToken(token));
    }
    clearAuthCookie(res, OWNER_COOKIE_NAME);
    res.json({ ok: true });
  });

  // ─── Gestão de Segurança & TOTP (Somente Proprietário 2FA) ─────────────────
  app.get('/api/owner/totp/status', requireOwnerAuth, (req: AuthenticatedRequest, res) => {
    const sec = getUserSecurityById(req.authUser!.id);
    res.json({
      totpEnabled: Boolean(sec?.totpEnabled),
      totpVerifiedAt: sec?.user.totpVerifiedAt ?? null,
      username: req.authUser!.username,
    });
  });

  app.post('/api/owner/totp/reconfigure-init', requireOwnerAuth, async (req: AuthenticatedRequest, res) => {
    const { currentPassword, currentCode } = req.body ?? {};
    const sec = getUserSecurityById(req.authUser!.id);
    if (!sec) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }
    if (typeof currentPassword !== 'string' || !verifyPassword(currentPassword, sec.passwordHash)) {
      logAudit(sec.user.username, 'FALHA_RECONFIG_2FA_SENHA', 'auth', sec.user.id, 'Senha atual incorreta ao tentar reconfigurar 2FA');
      res.status(401).json({ error: 'Senha atual do proprietário incorreta.' });
      return;
    }
    if (sec.totpEnabled && sec.totpSecretEnc) {
      if (typeof currentCode !== 'string' || !currentCode.trim()) {
        res.status(400).json({ error: 'Informe o código atual do autenticador para confirmar a troca.' });
        return;
      }
      const currentSecret = decryptSecret(sec.totpSecretEnc);
      const check = verifyTotpCode(currentCode, currentSecret);
      if (!check.valid) {
        logAudit(sec.user.username, 'FALHA_RECONFIG_2FA_CODIGO', 'auth', sec.user.id, 'Código TOTP atual incorreto ao tentar reconfigurar 2FA');
        res.status(401).json({ error: 'Código atual do aplicativo autenticador inválido.' });
        return;
      }
    }

    const newSecret = generateTotpSecret();
    const challenge = createMfaChallenge({
      userId: sec.user.id,
      pendingSecretEnc: encryptSecret(newSecret),
      ip: getClientIp(req),
    });
    const qr = await generateTotpQrData(sec.user.username, newSecret);
    res.json({
      challengeId: challenge.id,
      qrCodeDataUrl: qr.qrCodeDataUrl,
      manualKey: qr.manualKey,
      expiresAt: challenge.expiresAt,
    });
  });

  app.post('/api/owner/totp/reconfigure-confirm', requireOwnerAuth, (req: AuthenticatedRequest, res) => {
    const { challengeId, code } = req.body ?? {};
    if (typeof challengeId !== 'string' || typeof code !== 'string') {
      res.status(400).json({ error: 'Informe o código de confirmação do novo autenticador.' });
      return;
    }

    const challenge = getMfaChallenge(challengeId.trim());
    if (
      !challenge ||
      challenge.consumedAt ||
      !challenge.pendingSecretEnc ||
      challenge.userId !== req.authUser!.id ||
      new Date(challenge.expiresAt).getTime() <= Date.now()
    ) {
      res.status(401).json({ error: 'Solicitação expirada ou inválida. Inicie novamente.' });
      return;
    }

    const secret = decryptSecret(challenge.pendingSecretEnc);
    const verification = verifyTotpCode(code, secret);
    if (!verification.valid) {
      incrementMfaChallengeAttempts(challenge.id);
      res.status(401).json({ error: 'Código inválido no novo autenticador. Verifique o horário do celular e tente novamente.' });
      return;
    }

    enableUserTotp(req.authUser!.id, challenge.pendingSecretEnc, verification.timeStep);
    consumeMfaChallenge(challenge.id);
    logAudit(req.authUser!.username, 'RECONFIGURACAO_2FA', 'auth', req.authUser!.id, 'Chave TOTP do proprietário reconfigurada com sucesso');
    res.json({ ok: true, totpEnabled: true });
  });

  app.get('/api/owner/sessions', requireOwnerAuth, (req: AuthenticatedRequest, res) => {
    res.json(listActiveSessions(req.authSessionId));
  });

  app.post('/api/owner/sessions/:id/revoke', requireOwnerAuth, (req: AuthenticatedRequest, res) => {
    const ok = revokeSessionById(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Sessão não encontrada ou já encerrada.' });
      return;
    }
    logAudit(req.authUser!.username, 'REVOGACAO_SESSAO', 'auth', req.params.id, `Sessão ${req.params.id} encerrada pelo proprietário`);
    res.json({ ok: true });
  });

  // ─── Endpoints Administrativos Protegidos (Somente Proprietário 2FA + RBAC) ──
  app.get('/api/admin/stats', requireOwnerAuth, requireOwnerPermission('viewReports'), (_req, res) => {
    res.json(getAdminStats());
  });

  app.get('/api/admin/clients', requireOwnerAuth, requireOwnerPermission('viewReports'), (_req, res) => {
    res.json(listClients());
  });

  app.get('/api/admin/audit-logs', requireOwnerAuth, requireOwnerPermission('viewReports'), (_req, res) => {
    res.json(getAuditLogs(300));
  });

  app.get('/api/admin/audit', requireOwnerAuth, requireOwnerPermission('viewReports'), (_req, res) => {
    res.json({ logs: getAuditLogs(300) });
  });

  app.put('/api/admin/settings', requireOwnerAuth, requireOwnerPermission('editPricing'), (req: AuthenticatedRequest, res) => {
    try {
      const updated = updateSettings(req.body ?? {}, req.authUser!.username);
      res.json(updated);
    } catch (err) {
      console.error('Erro ao atualizar configurações:', err);
      res.status(400).json({ error: 'Erro ao atualizar configurações.' });
    }
  });

  app.put('/api/admin/bikes/:id', requireOwnerAuth, requireOwnerPermission('editRecords'), (req: AuthenticatedRequest, res) => {
    const updated = updateBikeAdmin(req.params.id, req.body ?? {}, req.authUser!.username);
    if (!updated) {
      res.status(404).json({ error: 'Registro não encontrado.' });
      return;
    }
    res.json(updated);
  });

  app.post('/api/admin/bikes/:idOrSerial/checkout', requireOwnerAuth, requireOwnerPermission('editRecords'), (req: AuthenticatedRequest, res) => {
    const markPaid = req.body?.markPaid !== false;
    const updated = checkoutBike(req.params.idOrSerial, `${req.authUser!.fullName} (@${req.authUser!.username})`, markPaid);
    if (!updated) {
      res.status(404).json({ error: 'Registro não encontrado para saída.' });
      return;
    }
    res.json(updated);
  });

  // ─── Endpoints SaaS do Dono (Gestores, Bicicletários e Mensalidades) ─────────
  app.get('/api/owner/saas-overview', requireOwnerAuth, requireOwnerPermission('viewReports'), (_req, res) => {
    res.json(getOwnerSaasOverview());
  });

  app.get('/api/owner/managers', requireOwnerAuth, requireOwnerPermission('manageUsers'), (_req, res) => {
    res.json(listManagersWithDetails());
  });

  app.post('/api/owner/managers', requireOwnerAuth, requireOwnerPermission('manageUsers'), (req: AuthenticatedRequest, res) => {
    const body = req.body ?? {};
    const stationName = typeof body.stationName === 'string' ? body.stationName.trim() : '';
    const managerName = typeof body.managerName === 'string' ? body.managerName.trim() : '';

    if (stationName.length < 2) {
      res.status(400).json({ error: 'Informe o nome do bicicletário.' });
      return;
    }
    // Validação de tamanho máximo para evitar injeção e DoS
    if (stationName.length > 100) {
      res.status(400).json({ error: 'Nome do bicicletário muito longo (máx. 100 caracteres).' });
      return;
    }
    if (managerName.length > 100) {
      res.status(400).json({ error: 'Nome do gestor muito longo (máx. 100 caracteres).' });
      return;
    }

    const op = body.operator && typeof body.operator === 'object' && body.operator.username
      ? {
          fullName: String(body.operator.fullName || 'Operador').trim(),
          username: String(body.operator.username).trim().toLowerCase(),
          password: String(body.operator.password || ''),
        }
      : null;

    const mgr = body.managerAccess && typeof body.managerAccess === 'object' && body.managerAccess.username
      ? {
          fullName: String(body.managerAccess.fullName || managerName || 'Gestor').trim(),
          username: String(body.managerAccess.username).trim().toLowerCase(),
          password: String(body.managerAccess.password || ''),
          googleEmail: typeof body.managerAccess.googleEmail === 'string' ? body.managerAccess.googleEmail.trim().toLowerCase() : '',
        }
      : null;

    if (!op && !mgr) {
      res.status(400).json({ error: 'Preencha pelo menos um acesso (Operador ou Painel do Gestor).' });
      return;
    }
    if (op && (op.username.length < 3 || op.password.length < 6)) {
      res.status(400).json({ error: 'Login (mín. 3) e senha (mín. 6) do Operador são obrigatórios.' });
      return;
    }
    if (mgr && (mgr.username.length < 3 || mgr.password.length < 6)) {
      res.status(400).json({ error: 'Login (mín. 3) e senha (mín. 6) do Gestor são obrigatórios.' });
      return;
    }
    if (op && mgr && op.username === mgr.username) {
      res.status(400).json({ error: 'O login do Operador e o do Gestor devem ser diferentes.' });
      return;
    }
    if (op?.username === OWNER_EXCLUSIVE_LOGIN || mgr?.username === OWNER_EXCLUSIVE_LOGIN) {
      res.status(400).json({ error: 'Este login é reservado exclusivamente ao Proprietário.' });
      return;
    }

    try {
      const created = createManagerWithAccesses(
        {
          stationName,
          address: typeof body.address === 'string' ? body.address : '',
          managerName: managerName || mgr?.fullName || op?.fullName || 'Gestor',
          whatsapp: typeof body.whatsapp === 'string' ? body.whatsapp : '',
          email: typeof body.email === 'string' ? body.email : '',
          plan: typeof body.plan === 'string' ? body.plan : 'Mensal',
          monthlyFee: body.monthlyFee !== undefined ? Number(body.monthlyFee) : 99.9,
          dueDay: body.dueDay !== undefined ? Number(body.dueDay) : 10,
          nextDueDate: typeof body.nextDueDate === 'string' ? body.nextDueDate : undefined,
          notes: typeof body.notes === 'string' ? body.notes : '',
          operator: op,
          managerAccess: mgr,
        },
        req.authUser!.username,
      );
      res.status(201).json(created);
    } catch (err) {
      console.error('Erro ao criar gestor:', err);
      res.status(400).json({ error: err instanceof Error ? err.message : 'Login já existe ou dados inválidos.' });
    }
  });

  app.put('/api/owner/managers/:id', requireOwnerAuth, requireOwnerPermission('manageUsers'), (req: AuthenticatedRequest, res) => {
    try {
      const updated = updateManagerWithAccesses(req.params.id, req.body ?? {}, req.authUser!.username);
      if (!updated) {
        res.status(404).json({ error: 'Gestor / Bicicletário não encontrado.' });
        return;
      }
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Falha ao atualizar gestor.' });
    }
  });

  app.delete('/api/owner/managers/:id', requireOwnerAuth, requireOwnerPermission('manageUsers'), (req: AuthenticatedRequest, res) => {
    try {
      const ok = deleteManagerAndAccesses(req.params.id, req.authUser!.username);
      if (!ok) {
        res.status(404).json({ error: 'Gestor não encontrado.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao excluir gestor.' });
    }
  });

  app.post('/api/owner/managers/:id/pay', requireOwnerAuth, requireOwnerPermission('manageUsers'), (req: AuthenticatedRequest, res) => {
    const body = req.body ?? {};
    const validMethod: PaymentMethod =
      body.paymentMethod === 'Dinheiro' || body.paymentMethod === 'Cartão' || body.paymentMethod === 'Transferência'
        ? body.paymentMethod
        : 'Pix';
    try {
      const result = recordManagerPayment(
        {
          managerId: req.params.id,
          amount: body.amount !== undefined ? Number(body.amount) : undefined,
          paymentMethod: validMethod,
          paidDate: typeof body.paidDate === 'string' ? body.paidDate : undefined,
          referenceMonth: typeof body.referenceMonth === 'string' ? body.referenceMonth : undefined,
          notes: typeof body.notes === 'string' ? body.notes : '',
          advanceMonths: body.advanceMonths !== undefined ? Number(body.advanceMonths) : 1,
        },
        req.authUser!.username,
      );
      if (!result) {
        res.status(404).json({ error: 'Gestor não encontrado.' });
        return;
      }
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao registrar pagamento.' });
    }
  });

  app.post('/api/owner/managers/:id/toggle-block', requireOwnerAuth, requireOwnerPermission('manageUsers'), (req: AuthenticatedRequest, res) => {
    const blocked = Boolean(req.body?.blocked);
    const updated = toggleManagerBlocked(req.params.id, blocked, req.authUser!.username);
    if (!updated) {
      res.status(404).json({ error: 'Gestor não encontrado.' });
      return;
    }
    res.json(updated);
  });

  app.post('/api/owner/managers/:id/reminder', requireOwnerAuth, requireOwnerPermission('manageUsers'), (req: AuthenticatedRequest, res) => {
    const result = sendManagerPaymentReminder(req.params.id, req.authUser!.username);
    if (!result) {
      res.status(404).json({ error: 'Gestor não encontrado.' });
      return;
    }
    res.json(result);
  });

  app.get('/api/owner/manager-payments', requireOwnerAuth, requireOwnerPermission('viewReports'), (_req, res) => {
    res.json(listAllManagerPayments());
  });

  app.delete('/api/admin/bikes', requireOwnerAuth, requireOwnerPermission('deleteRecords'), (req: AuthenticatedRequest, res) => {
    const deletedCount = deleteAllBikesAdmin(req.authUser!.username);
    res.json({ ok: true, deletedCount });
  });

  app.delete('/api/admin/bikes/:id', requireOwnerAuth, requireOwnerPermission('deleteRecords'), (req: AuthenticatedRequest, res) => {
    const ok = deleteBikeAdmin(req.params.id, req.authUser!.username);
    if (!ok) {
      res.status(404).json({ error: 'Registro não encontrado.' });
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/users', requireOwnerAuth, requireOwnerPermission('manageUsers'), (_req, res) => {
    res.json(listUsers());
  });

  app.post('/api/admin/users', requireOwnerAuth, requireOwnerPermission('manageUsers'), (req: AuthenticatedRequest, res) => {
    const { username, fullName, password, role, stationName, address, googleEmail } = req.body ?? {};
    if (typeof username !== 'string' || username.trim().length < 3) {
      res.status(400).json({ error: 'Nome de usuário deve ter pelo menos 3 caracteres.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'A senha deve ter pelo menos 6 caracteres.' });
      return;
    }
    const validRole: UserRole = role === 'admin' || role === 'gerente' ? role : 'operador';
    // Permissões derivadas estritamente do papel no servidor (proteção contra elevação)
    const enforcedPermissions = defaultPermissionsForRole(validRole);

    try {
      const created = createUser(
        {
          username,
          fullName: typeof fullName === 'string' && fullName.trim() ? fullName : username,
          password,
          role: validRole,
          permissions: enforcedPermissions,
          stationName: typeof stationName === 'string' ? stationName : '',
          address: typeof address === 'string' ? address : '',
          googleEmail: typeof googleEmail === 'string' ? googleEmail.trim().toLowerCase() : '',
        },
        req.authUser!.username,
      );
      res.status(201).json(created);
    } catch (err) {
      console.error('Erro ao criar usuário:', err);
      res.status(400).json({ error: 'Usuário já existe ou dados inválidos.' });
    }
  });

  app.put('/api/admin/users/:id', requireOwnerAuth, requireOwnerPermission('manageUsers'), (req: AuthenticatedRequest, res) => {
    const patch = { ...(req.body ?? {}) } as Record<string, unknown>;
    if (patch.role === 'operador') {
      // Operador jamais pode acumular permissões administrativas
      patch.permissions = defaultPermissionsForRole('operador');
    }
    const updated = updateUser(req.params.id, patch, req.authUser!.username);
    if (!updated) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }
    res.json(updated);
  });

  app.delete('/api/admin/users/:id', requireOwnerAuth, requireOwnerPermission('manageUsers'), (req: AuthenticatedRequest, res) => {
    try {
      const ok = deleteUser(req.params.id, req.authUser!.username);
      if (!ok) {
        res.status(404).json({ error: 'Usuário não encontrado.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao excluir usuário.' });
    }
  });

  app.get('/api/admin/backup', requireOwnerAuth, requireOwnerPermission('backupRestore'), (req: AuthenticatedRequest, res) => {
    const backup = exportBackup(req.authUser!.username);
    res.json(backup);
  });

  app.post('/api/admin/restore', requireOwnerAuth, requireOwnerPermission('backupRestore'), (req: AuthenticatedRequest, res) => {
    try {
      const result = restoreBackup(req.body ?? {}, req.authUser!.username);
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Falha ao restaurar backup.' });
    }
  });

  // ─── Clientes Online (Gerenciamento do Proprietário) ────────────────────────
  const onlineClientsMap = new Map<string, { name: string; phone: string; loginAt: string; bikesCount: number }>();

  app.post('/api/owner/client-login', requireOperationalAuth, (req, res) => {
    const { phone, name } = req.body ?? {};
    if (typeof phone !== 'string' || !phone.trim()) {
      res.status(400).json({ error: 'Telefone inválido.' });
      return;
    }
    const digits = phone.replace(/\D/g, '');
    const allBikes = listBikes();
    const bikesCount = allBikes.filter((b) => {
      const bDigits = b.clientPhone.replace(/\D/g, '');
      return bDigits === digits && b.status === 'Guardada';
    }).length;
    onlineClientsMap.set(digits, {
      phone: phone.trim(),
      name: typeof name === 'string' && name.trim() ? name.trim() : 'Cliente',
      loginAt: new Date().toISOString(),
      bikesCount,
    });
    res.json({ ok: true, bikesCount });
  });

  app.post('/api/owner/client-logout', requireOperationalAuth, (req, res) => {
    const { phone } = req.body ?? {};
    if (typeof phone === 'string') {
      const digits = phone.replace(/\D/g, '');
      onlineClientsMap.delete(digits);
    }
    res.json({ ok: true });
  });

  app.get('/api/owner/online-clients', requireOwnerAuth, (_req, res) => {
    const cutoff = Date.now() - 30 * 60 * 1000;
    for (const [key, val] of onlineClientsMap.entries()) {
      if (new Date(val.loginAt).getTime() < cutoff) onlineClientsMap.delete(key);
    }
    res.json(Array.from(onlineClientsMap.values()));
  });

  // ─── Bloqueio Estrito no Servidor para Rotas Restritas por URL Direta ──────
  app.use((req, res, next) => {
    if (req.method !== 'GET') {
      next();
      return;
    }
    const cleanPath = req.path.toLowerCase().replace(/\/+$/, '') || '/';
    if (!RESTRICTED_HTML_PATHS.has(cleanPath)) {
      next();
      return;
    }

    const cookies = parseCookies(req.headers.cookie);
    const ownerResolved = resolveDbSessionFromToken(cookies[OWNER_COOKIE_NAME] || null);
    const isOwnerAuthenticated = Boolean(
      ownerResolved &&
      ownerResolved.session.scope === 'owner' &&
      ownerResolved.session.twoFactorVerified &&
      ownerResolved.user.role === 'admin',
    );

    if (!isOwnerAuthenticated) {
      const opResolved = resolveDbSessionFromToken(cookies[OPERATOR_COOKIE_NAME] || null);
      if (opResolved && (opResolved.session.scope === 'operator' || opResolved.user.role !== 'admin')) {
        logAudit(
          opResolved.user.username,
          'ACESSO_NAO_AUTORIZADO_URL',
          'auth',
          opResolved.user.id,
          `Operador tentou acessar URL restrita '${req.originalUrl}' diretamente (IP ${getClientIp(req)})`,
        );
        res.status(403).type('html').send(renderAccessDeniedHtml(opResolved.user.username));
        return;
      }

      // Usuário não autenticado tentando acessar rotas administrativas antigas -> redireciona para /acesso-restrito
      if (cleanPath !== '/acesso-restrito') {
        res.redirect(302, '/acesso-restrito');
        return;
      }
    }

    next();
  });

  // ─── Vite Middleware (Dev) or Static Dist (Prod) ───────────────────────────
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PedalPoint server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PedalPoint server:', err);
  process.exit(1);
});
