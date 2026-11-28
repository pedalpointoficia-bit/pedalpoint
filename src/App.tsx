import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, RefreshCw, WifiOff } from 'lucide-react';
import { BikeListColumn } from './components/BikeListColumn';
import { CameraColumn, type CameraColumnHandle } from './components/CameraColumn';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './components/LandingPage';
import { ManagerDashboard } from './components/ManagerDashboard';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import { OwnerAuthPage } from './components/OwnerAuthPage';
import { OwnerDashboard } from './components/OwnerDashboard';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ReceiptModal } from './components/ReceiptModal';
import { RegistrationColumn, type RegistrationFormState } from './components/RegistrationColumn';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { formatCurrencyBRL, getParkedHours, getTodayYMD } from './lib/formatters';
import {
  cacheBikes,
  cacheSettings,
  clearOutbox,
  clearPrivateData,
  getCachedBikes,
  getCachedSettings,
  getOutboxCounts,
  queueOfflineCheckout,
  queueOfflineEntry,
} from './lib/indexedDb';
import type { AuthSession, BikeRecord, PaymentStatus, PricingSettings } from './types';

const DEFAULT_SETTINGS: PricingSettings = {
  baseRate: 3.0,
  baseYear: 2026,
  annualIncrement: 0.5,
  adjustmentIntervalYears: 1,
  autoAdjustEnabled: true,
  manualOverrideRate: null,
  maxCapacity: 100,
  pendingAlertHours: 12,
  currentRate: 3.0,
  nextAdjustmentYear: 2027,
  nextAdjustmentRate: 3.5,
  updatedAt: new Date().toISOString(),
};

const EMPTY_FORM: RegistrationFormState = {
  clientName: '',
  clientPhone: '',
  bikeModel: '',
  bikeColor: '',
  notes: '',
  paymentStatus: 'Pago',
};

const OPERATOR_SESSION_STORAGE_KEY = 'pedalpoint_operator_session';
const MANAGER_SESSION_STORAGE_KEY = 'pedalpoint_manager_session';
const OWNER_SESSION_STORAGE_KEY = 'pedalpoint_owner_session';

const MANAGER_PATH = '/gestor';

const RESTRICTED_PATHS = new Set([
  '/acesso-restrito',
  '/admin',
  '/administrador',
  '/dono',
  '/owner',
  '/painel-dono',
]);

function normalizePath(pathname: string): string {
  const clean = pathname.toLowerCase().replace(/\/+$/, '');
  return clean || '/';
}

function isRestrictedPath(pathname: string): boolean {
  return RESTRICTED_PATHS.has(normalizePath(pathname));
}

function readStoredSession(storageKey: string): AuthSession | null {
  try {
    const raw = window.sessionStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    return parsed?.token && parsed?.user ? parsed : null;
  } catch {
    return null;
  }
}

function writeStoredSession(storageKey: string, session: AuthSession | null): void {
  try {
    if (session) {
      window.sessionStorage.setItem(storageKey, JSON.stringify(session));
    } else {
      window.sessionStorage.removeItem(storageKey);
    }
  } catch {
    // silencia
  }
}

export default function App() {
  const isOnline = useOnlineStatus();
  const [pathname, setPathname] = useState<string>(() => normalizePath(window.location.pathname));

  useEffect(() => {
    const onPopState = () => setPathname(normalizePath(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateHome = useCallback(() => {
    window.history.replaceState({}, '', '/');
    setPathname('/');
  }, []);

  if (isRestrictedPath(pathname)) {
    return (
      <ErrorBoundary fallbackTitle="Erro na Área Restrita do Proprietário">
        <OwnerRouteRoot
          pathname={pathname}
          onNavigateHome={navigateHome}
        />
      </ErrorBoundary>
    );
  }

  if (pathname === MANAGER_PATH) {
    return (
      <ErrorBoundary fallbackTitle="Erro no Painel do Gestor">
        <ManagerRouteRoot onNavigateHome={navigateHome} />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary fallbackTitle="Erro no Sistema Operacional PedalPoint">
      <OperatorRouteRoot
        isOnline={isOnline}
        pathname={pathname}
        onNavigateHome={navigateHome}
        onAdminAccess={(session) => {
          writeStoredSession(OPERATOR_SESSION_STORAGE_KEY, null);
          void fetch('/api/operator/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
          if (session.scope === 'manager') {
            writeStoredSession(MANAGER_SESSION_STORAGE_KEY, session);
            window.history.replaceState({}, '', MANAGER_PATH);
            setPathname(MANAGER_PATH);
          } else {
            writeStoredSession(OWNER_SESSION_STORAGE_KEY, session);
            window.history.replaceState({}, '', '/acesso-restrito');
            setPathname('/acesso-restrito');
          }
        }}
      />
    </ErrorBoundary>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// ÁREA EXCLUSIVA DO PROPRIETÁRIO (/acesso-restrito)
// Completamente separada da tela e da sessão do operador.
// ═════════════════════════════════════════════════════════════════════════════
function OwnerRouteRoot({
  pathname,
  onNavigateHome,
}: {
  pathname: string;
  onNavigateHome: () => void;
}) {
  const [ownerSession, setOwnerSession] = useState<AuthSession | null>(() => {
    const stored = readStoredSession(OWNER_SESSION_STORAGE_KEY);
    if (stored?.scope === 'owner' && stored.twoFactorVerified && stored.user.role === 'admin') {
      return stored;
    }
    return null;
  });
  const [checking, setChecking] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [operatorBlocked, setOperatorBlocked] = useState(false);
  const [blockedMessage, setBlockedMessage] = useState<string | undefined>(undefined);

  const verifyServerSession = useCallback(async () => {
    setChecking(true);
    try {
      const stored = readStoredSession(OWNER_SESSION_STORAGE_KEY);
      const headers: Record<string, string> = {};
      if (stored?.token && stored.scope === 'owner') {
        headers.Authorization = `Bearer ${stored.token}`;
      }

      const res = await fetch('/api/owner/session', {
        headers,
        credentials: 'include',
      });

      if (res.status === 403) {
        const data = (await res.json()) as { error?: string };
        writeStoredSession(OWNER_SESSION_STORAGE_KEY, null);
        setOwnerSession(null);
        setOperatorBlocked(true);
        setBlockedMessage(data.error);
        return;
      }

      const data = (await res.json()) as {
        authenticated?: boolean;
        operatorBlocked?: boolean;
        needsSetup?: boolean;
        user?: AuthSession['user'];
        scope?: 'owner';
        twoFactorVerified?: boolean;
        expiresAt?: string;
      };

      if (
        res.ok &&
        data.authenticated &&
        data.twoFactorVerified &&
        data.scope === 'owner' &&
        data.user?.role === 'admin'
      ) {
        const resolvedToken = stored?.token || '__cookie__';
        const verified: AuthSession = {
          token: resolvedToken,
          user: data.user,
          scope: 'owner',
          twoFactorVerified: true,
          expiresAt: data.expiresAt,
        };
        writeStoredSession(OWNER_SESSION_STORAGE_KEY, verified);
        setOwnerSession(verified);
        setOperatorBlocked(false);
      } else {
        writeStoredSession(OWNER_SESSION_STORAGE_KEY, null);
        setOwnerSession(null);
        setNeedsSetup(Boolean(data.needsSetup));
        setOperatorBlocked(Boolean(data.operatorBlocked));

        if (pathname !== '/acesso-restrito') {
          window.history.replaceState({}, '', '/acesso-restrito');
        }
      }
    } catch {
      writeStoredSession(OWNER_SESSION_STORAGE_KEY, null);
      setOwnerSession(null);
    } finally {
      setChecking(false);
    }
  }, [pathname]);

  useEffect(() => {
    void verifyServerSession();
  }, [verifyServerSession]);

  const handleAuthenticated = useCallback((session: AuthSession) => {
    writeStoredSession(OWNER_SESSION_STORAGE_KEY, session);
    setOwnerSession(session);
    setOperatorBlocked(false);
    setNeedsSetup(false);
  }, []);

  const handleLogout = useCallback(async () => {
    const stored = readStoredSession(OWNER_SESSION_STORAGE_KEY);
    try {
      await fetch('/api/owner/logout', {
        method: 'POST',
        headers: stored?.token && stored.token !== '__cookie__' ? { Authorization: `Bearer ${stored.token}` } : {},
        credentials: 'include',
      });
    } catch {
      // ignora erro de rede ao sair
    }
    writeStoredSession(OWNER_SESSION_STORAGE_KEY, null);
    setOwnerSession(null);
    window.history.replaceState({}, '', '/acesso-restrito');
  }, []);

  if (checking) {
    return (
      <div className="min-h-screen bg-[#071746] text-white flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-emerald-400 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-blue-200 font-semibold">Verificando credenciais administrativas...</p>
        </div>
      </div>
    );
  }

  if (!ownerSession || !ownerSession.twoFactorVerified || ownerSession.scope !== 'owner') {
    return (
      <OwnerAuthPage
        needsSetup={needsSetup}
        operatorBlocked={operatorBlocked}
        blockedMessage={blockedMessage}
        onAuthenticated={handleAuthenticated}
        onGoToOperatorLogin={onNavigateHome}
      />
    );
  }

  return (
    <OwnerDashboard
      authToken={ownerSession.token === '__cookie__' ? '' : ownerSession.token}
      adminName={ownerSession.user.fullName || 'Proprietário'}
      onLogout={() => void handleLogout()}
    />
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// ÁREA DO GESTOR (/gestor)
// Ao clicar em Sair, encerra a sessão do gestor e volta sempre para a página inicial (/).
// ═════════════════════════════════════════════════════════════════════════════
function ManagerRouteRoot({ onNavigateHome }: { onNavigateHome: () => void }) {
  const [managerSession, setManagerSession] = useState<AuthSession | null>(() => {
    const stored = readStoredSession(MANAGER_SESSION_STORAGE_KEY);
    return stored?.scope === 'manager' ? stored : null;
  });
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;
    const stored = readStoredSession(MANAGER_SESSION_STORAGE_KEY);
    const headers: Record<string, string> = {};
    if (stored?.token && stored.token !== '__cookie__') {
      headers.Authorization = `Bearer ${stored.token}`;
    }

    fetch('/api/manager/session', { headers, credentials: 'include' })
      .then(async (res) => {
        if (!active) return;
        if (res.ok) {
          const data = (await res.json()) as {
            authenticated?: boolean;
            user?: AuthSession['user'];
            scope?: AuthSession['scope'];
            billing?: AuthSession['billing'];
          };
          if (data.authenticated && data.user && data.scope === 'manager') {
            const validSession: AuthSession = {
              token: stored?.token || '__cookie__',
              user: data.user,
              scope: 'manager',
              twoFactorVerified: false,
              billing: data.billing,
            };
            writeStoredSession(MANAGER_SESSION_STORAGE_KEY, validSession);
            setManagerSession(validSession);
            return;
          }
        }
        writeStoredSession(MANAGER_SESSION_STORAGE_KEY, null);
        setManagerSession(null);
        onNavigateHome();
      })
      .catch(() => {
        if (!active) return;
        writeStoredSession(MANAGER_SESSION_STORAGE_KEY, null);
        setManagerSession(null);
        onNavigateHome();
      })
      .finally(() => {
        if (active) setChecking(false);
      });

    return () => {
      active = false;
    };
  }, [onNavigateHome]);

  const handleManagerExit = useCallback(async () => {
    const stored = readStoredSession(MANAGER_SESSION_STORAGE_KEY);
    try {
      await Promise.all([
        fetch('/api/manager/logout', {
          method: 'POST',
          headers: stored?.token && stored.token !== '__cookie__' ? { Authorization: `Bearer ${stored.token}` } : {},
          credentials: 'include',
        }),
        fetch('/api/operator/logout', {
          method: 'POST',
          credentials: 'include',
        }),
      ]);
    } catch {
      // ignora erro de rede ao sair
    }
    // Limpa dados privados de clientes/bikes do IndexedDB ao fazer logout
    await clearPrivateData();
    writeStoredSession(MANAGER_SESSION_STORAGE_KEY, null);
    writeStoredSession(OPERATOR_SESSION_STORAGE_KEY, null);
    setManagerSession(null);
    onNavigateHome();
  }, [onNavigateHome]);

  if (checking && !managerSession) {
    return (
      <div className="min-h-screen bg-[#071746] text-white flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-purple-400 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-purple-200 font-semibold">Carregando Painel do Gestor...</p>
        </div>
      </div>
    );
  }

  if (!managerSession) {
    return null;
  }

  return (
    <ManagerDashboard
      session={managerSession}
      onLogout={() => void handleManagerExit()}
    />
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// ÁREA DO OPERADOR (/)
// Sem botões, links ou caminhos para a área administrativa.
// ═════════════════════════════════════════════════════════════════════════════
function OperatorRouteRoot({
  isOnline,
  pathname,
  onNavigateHome,
  onAdminAccess,
}: {
  isOnline: boolean;
  pathname: string;
  onNavigateHome: () => void;
  onAdminAccess?: (session: AuthSession) => void;
}) {
  const [operatorSession, setOperatorSession] = useState<AuthSession | null>(() =>
    readStoredSession(OPERATOR_SESSION_STORAGE_KEY),
  );
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;
    const stored = readStoredSession(OPERATOR_SESSION_STORAGE_KEY);
    const headers: Record<string, string> = {};
    if (stored?.token && stored.token !== '__cookie__') {
      headers.Authorization = `Bearer ${stored.token}`;
    }

    fetch('/api/operator/me', { headers, credentials: 'include' })
      .then(async (res) => {
        if (!active) return;
        if (res.ok) {
          const data = (await res.json()) as { user?: AuthSession['user']; scope?: 'operator' | 'owner' | 'manager' };
          if (data.user && data.scope === 'operator') {
            const validSession: AuthSession = {
              token: stored?.token || '__cookie__',
              user: data.user,
              scope: 'operator',
              twoFactorVerified: false,
            };
            writeStoredSession(OPERATOR_SESSION_STORAGE_KEY, validSession);
            setOperatorSession(validSession);
            return;
          }
        }
        writeStoredSession(OPERATOR_SESSION_STORAGE_KEY, null);
        setOperatorSession(null);
      })
      .catch(() => {
        // Se offline e há sessão em cache, mantém operação offline
        if (!navigator.onLine && stored) {
          setOperatorSession(stored);
        } else {
          setOperatorSession(null);
        }
      })
      .finally(() => {
        if (active) setChecking(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleOperatorAccess = useCallback((session: AuthSession) => {
    writeStoredSession(MANAGER_SESSION_STORAGE_KEY, null);
    void fetch('/api/manager/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
    writeStoredSession(OPERATOR_SESSION_STORAGE_KEY, session);
    setOperatorSession(session);
    if (pathname !== '/') {
      onNavigateHome();
    }
  }, [onNavigateHome, pathname]);

  const handleOperatorExit = useCallback(async () => {
    const stored = readStoredSession(OPERATOR_SESSION_STORAGE_KEY);
    try {
      await fetch('/api/operator/logout', {
        method: 'POST',
        headers: stored?.token && stored.token !== '__cookie__' ? { Authorization: `Bearer ${stored.token}` } : {},
        credentials: 'include',
      });
    } catch {
      // ignora erro de rede ao sair
    }
    // Limpa dados privados de clientes/bikes do IndexedDB ao fazer logout
    await clearPrivateData();
    writeStoredSession(OPERATOR_SESSION_STORAGE_KEY, null);
    writeStoredSession(MANAGER_SESSION_STORAGE_KEY, null);
    setOperatorSession(null);
    onNavigateHome();
  }, [onNavigateHome]);

  if (checking) {
    return (
      <div className="min-h-screen bg-[#071746] text-white flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-emerald-400 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-blue-200 font-semibold">Carregando PedalPoint...</p>
        </div>
      </div>
    );
  }

  if (!operatorSession) {
    return (
      <LandingPage
        key={`landing-${pathname}`}
        onOperatorAccess={handleOperatorAccess}
        onAdminAccess={onAdminAccess}
      />
    );
  }

  return (
    <OperatorApp
      isOnline={isOnline}
      session={operatorSession}
      onExitOperator={() => void handleOperatorExit()}
    />
  );
}

// ─── Sistema Operacional do Bicicletário ─────────────────────────────────────
interface OperatorAppProps {
  isOnline: boolean;
  session: AuthSession;
  onExitOperator: () => void;
}

function OperatorApp({ isOnline, session, onExitOperator }: OperatorAppProps) {
  const [bikes, setBikes] = useState<BikeRecord[]>([]);
  const [settings, setSettings] = useState<PricingSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [syncState, setSyncState] = useState<'synced' | 'syncing' | 'pending' | 'offline'>('synced');
  const [pendingSyncCount, setPendingSyncCount] = useState(0);

  // Filtros
  const [searchQuery, setSearchQuery] = useState('');
  const [serialFilter, setSerialFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Todas' | 'Guardada' | 'Retirada'>('Todas');

  // Seleção & Formulário
  const cameraRef = useRef<CameraColumnHandle | null>(null);
  const [selectedBikeId, setSelectedBikeId] = useState<string | null>(null);
  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null);
  const [form, setForm] = useState<RegistrationFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modais / Toast
  const [receiptBike, setReceiptBike] = useState<BikeRecord | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<{ type: 'ok' | 'info' | 'err'; text: string } | null>(null);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | 'unsupported'>(() => {
    try {
      return typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
    } catch {
      return 'unsupported';
    }
  });

  const authHeaders = useMemo(() => {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (session?.token && session.token !== '__cookie__') {
      h.Authorization = `Bearer ${session.token}`;
    }
    return h;
  }, [session?.token]);

  const showToast = useCallback((type: 'ok' | 'info' | 'err', text: string) => {
    setToastMsg({ type, text });
    window.setTimeout(() => setToastMsg(null), 4000);
  }, []);

  const fetchAndSync = useCallback(async () => {
    const outbox = await getOutboxCounts();
    const outboxTotal = outbox.entries.length + outbox.checkouts.length;
    setPendingSyncCount(outboxTotal);

    if (!navigator.onLine) {
      setSyncState(outboxTotal > 0 ? 'pending' : 'offline');
      const [cachedB, cachedS] = await Promise.all([getCachedBikes(), getCachedSettings()]);
      setBikes(cachedB);
      if (cachedS) setSettings(cachedS);
      setLoading(false);
      return;
    }

    try {
      if (outboxTotal > 0) {
        setSyncState('syncing');
        const syncRes = await fetch('/api/sync', {
          method: 'POST',
          headers: authHeaders,
          credentials: 'include',
          body: JSON.stringify({ entries: outbox.entries, checkouts: outbox.checkouts }),
        });
        if (syncRes.status === 401) {
          onExitOperator();
          return;
        }
        if (syncRes.ok) {
          const payload = (await syncRes.json()) as { bikes: BikeRecord[]; settings: PricingSettings };
          await clearOutbox();
          await cacheBikes(payload.bikes);
          await cacheSettings(payload.settings);
          setBikes(payload.bikes);
          setSettings(payload.settings);
          setPendingSyncCount(0);
          setSyncState('synced');
          setLoading(false);
          showToast('ok', `${outboxTotal} registro(s) offline sincronizado(s) com o servidor.`);
          return;
        }
      }

      const [bikesRes, settingsRes] = await Promise.all([
        fetch('/api/bikes', { headers: authHeaders, credentials: 'include' }),
        fetch('/api/settings', { headers: authHeaders, credentials: 'include' }),
      ]);
      if (bikesRes.status === 401 || settingsRes.status === 401) {
        onExitOperator();
        return;
      }
      if (bikesRes.ok && settingsRes.ok) {
        const bikesData = (await bikesRes.json()) as BikeRecord[];
        const settingsData = (await settingsRes.json()) as PricingSettings;
        setBikes(bikesData);
        setSettings(settingsData);
        await Promise.all([cacheBikes(bikesData), cacheSettings(settingsData)]);
        setSyncState('synced');
      } else {
        throw new Error('Falha ao carregar dados');
      }
    } catch {
      const [cachedB, cachedS] = await Promise.all([getCachedBikes(), getCachedSettings()]);
      setBikes(cachedB);
      if (cachedS) setSettings(cachedS);
      setSyncState(outboxTotal > 0 ? 'pending' : 'offline');
    } finally {
      setLoading(false);
    }
  }, [authHeaders, onExitOperator, showToast]);

  useEffect(() => {
    void fetchAndSync();
  }, [fetchAndSync, isOnline]);

  useEffect(() => {
    if (!isOnline) return;
    const id = window.setInterval(() => {
      void fetchAndSync();
    }, 15000);
    return () => window.clearInterval(id);
  }, [isOnline, fetchAndSync]);

  const pendingBikes = useMemo(() => {
    const alertHours = settings?.pendingAlertHours ?? 12;
    return (bikes || []).filter((b) => {
      if (!b) return false;
      if (b.paymentStatus === 'Pendente') return true;
      if (b.status === 'Guardada' && b.entryIso && getParkedHours(b.entryIso) >= alertHours) {
        return true;
      }
      return false;
    });
  }, [bikes, settings?.pendingAlertHours]);

  const sendPushNotification = useCallback((title: string, body: string) => {
    try {
      if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.ready
          .then((reg) => {
            return reg.showNotification(title, {
              body,
              icon: '/pwa-192x192.png',
              badge: '/pwa-192x192.png',
              tag: 'pedalpoint-pending-payment',
            });
          })
          .catch(() => {
            new Notification(title, { body, icon: '/pwa-192x192.png' });
          });
      } else {
        new Notification(title, { body, icon: '/pwa-192x192.png' });
      }
    } catch {
      // silencia falha de push no navegador
    }
  }, []);

  const handleRequestNotificationPermission = async () => {
    try {
      if (typeof Notification === 'undefined') return;
      const perm = await Notification.requestPermission();
      setNotificationPermission(perm);
      if (perm === 'granted') {
        sendPushNotification(
          'PedalPoint Notificações Ativas',
          pendingBikes.length > 0
            ? `Existem ${pendingBikes.length} bicicleta(s) com pagamento pendente.`
            : 'Você receberá alertas quando houver pagamentos pendentes.',
        );
      }
    } catch {
      setNotificationPermission('unsupported');
    }
  };

  const filteredBikes = useMemo(() => {
    const q = (searchQuery || '').trim().toLowerCase();
    const sFilter = (serialFilter || '').trim().toLowerCase();
    return (bikes || []).filter((b) => {
      if (!b) return false;
      if (statusFilter !== 'Todas' && b.status !== statusFilter) return false;
      if (dateFilter && b.entryDate !== dateFilter) return false;
      if (sFilter && !(b.serialNumber || '').toLowerCase().includes(sFilter)) return false;
      if (q) {
        const sNum = (b.serialNumber || '').toLowerCase();
        const cName = (b.clientName || '').toLowerCase();
        const cPhone = (b.clientPhone || '').toLowerCase();
        const bModel = (b.bikeModel || '').toLowerCase();
        const bColor = (b.bikeColor || '').toLowerCase();
        const match =
          sNum.includes(q) ||
          cName.includes(q) ||
          cPhone.includes(q) ||
          bModel.includes(q) ||
          bColor.includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [bikes, searchQuery, serialFilter, dateFilter, statusFilter]);

  const selectedBike = useMemo(
    () => (bikes || []).find((b) => b && b.id === selectedBikeId) || null,
    [bikes, selectedBikeId],
  );

  const metrics = useMemo(() => {
    const today = getTodayYMD();
    let parked = 0;
    let todayRevenue = 0;
    for (const b of bikes || []) {
      if (b && b.status === 'Guardada') parked++;
      if (b && b.entryDate === today) todayRevenue += b.feeCharged || 0;
    }
    const maxCapacity = settings?.maxCapacity || 100;
    const occupancyPct = Math.min(100, Math.round((parked / maxCapacity) * 100));
    return { parked, todayRevenue, occupancyPct };
  }, [bikes, settings?.maxCapacity]);

  const handleSelectBike = (bike: BikeRecord) => {
    setSelectedBikeId(bike.id);
    setCapturedPhoto(bike.photoData);
    setForm({
      clientName: bike.clientName,
      clientPhone: bike.clientPhone,
      bikeModel: bike.bikeModel,
      bikeColor: bike.bikeColor,
      notes: bike.notes,
      paymentStatus: bike.paymentStatus,
    });
    setFormError(null);
  };

  const handleClearForm = () => {
    setSelectedBikeId(null);
    setCapturedPhoto(null);
    setForm(EMPTY_FORM);
    setFormError(null);
  };

  const submitEntry = async (photoOverride?: string | null, paymentStatusOverride?: PaymentStatus) => {
    setFormError(null);
    const activePhoto = photoOverride !== undefined ? photoOverride : capturedPhoto;
    const effectivePaymentStatus: PaymentStatus = paymentStatusOverride ?? form.paymentStatus;
    const rawClientName = form.clientName.trim();
    const rawClientPhone = form.clientPhone.trim();
    const rawBikeModel = form.bikeModel.trim();
    const rawBikeColor = form.bikeColor.trim();
    const clientName = rawClientName || 'Não informado';
    const clientPhone = rawClientPhone || 'Não informado';
    const bikeModel = rawBikeModel || 'Não informado';
    const bikeColor = rawBikeColor || 'Não informada';

    setIsSubmitting(true);
    try {
      if (navigator.onLine) {
        const res = await fetch('/api/bikes', {
          method: 'POST',
          headers: authHeaders,
          credentials: 'include',
          body: JSON.stringify({
            clientName: rawClientName,
            clientPhone: rawClientPhone,
            bikeModel: rawBikeModel,
            bikeColor: rawBikeColor,
            notes: form.notes.trim(),
            photoData: activePhoto,
            paymentStatus: effectivePaymentStatus,
          }),
        });
        if (res.status === 401) {
          onExitOperator();
          return;
        }
        if (!res.ok) {
          const errData = (await res.json()) as { error?: string };
          throw new Error(errData.error || 'Erro ao salvar entrada.');
        }
        const created = (await res.json()) as BikeRecord;
        const nextList = [created, ...bikes];
        setBikes(nextList);
        await cacheBikes(nextList);
        setSelectedBikeId(null);
        setCapturedPhoto(null);
        setForm(EMPTY_FORM);
        showToast(
          'ok',
          `Entrada registrada: ${created.serialNumber} (${
            created.paymentStatus === 'Pendente' ? 'Pagamento Pendente' : 'Pago'
          })`,
        );

        if (created.paymentStatus === 'Pendente') {
          sendPushNotification(
            'Novo Registro com Pagamento Pendente',
            `${created.serialNumber} · ${created.clientName} (${formatCurrencyBRL(created.feeCharged)})`,
          );
        }
      } else {
        throw new Error('OFFLINE_MODE');
      }
    } catch (err) {
      if (err instanceof Error && err.message !== 'OFFLINE_MODE' && navigator.onLine) {
        setFormError(err.message);
      } else {
        const now = new Date();
        const year = now.getFullYear();
        const localId = `offline-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const tempSerial = `PP-${year}-OFF${String(bikes.length + 1).padStart(3, '0')}`;
        const dateStr = getTodayYMD();
        const timeStr = now.toTimeString().slice(0, 8);
        const optimistic: BikeRecord = {
          id: localId,
          serialNumber: tempSerial,
          clientId: localId,
          clientName,
          clientPhone,
          bikeModel,
          bikeColor,
          notes: form.notes.trim(),
          photoData: activePhoto || null,
          status: 'Guardada',
          entryDate: dateStr,
          entryTime: timeStr,
          entryIso: now.toISOString(),
          exitDate: null,
          exitTime: null,
          exitIso: null,
          feeCharged: settings.currentRate,
          paymentStatus: effectivePaymentStatus,
          createdBy: 'Modo Offline',
          updatedAt: now.toISOString(),
          pendingSync: true,
        };
        await queueOfflineEntry(
          {
            localId,
            clientName: rawClientName,
            clientPhone: rawClientPhone,
            bikeModel: rawBikeModel,
            bikeColor: rawBikeColor,
            notes: optimistic.notes,
            photoData: optimistic.photoData,
            paymentStatus: optimistic.paymentStatus,
            entryIso: optimistic.entryIso,
            feeCharged: optimistic.feeCharged,
          },
          optimistic,
        );
        setBikes([optimistic, ...bikes]);
        setPendingSyncCount((c) => c + 1);
        setSyncState('pending');
        setSelectedBikeId(null);
        setCapturedPhoto(null);
        setForm(EMPTY_FORM);
        showToast(
          'info',
          `Salvo offline (${tempSerial} · ${
            optimistic.paymentStatus === 'Pendente' ? 'Pendente' : 'Pago'
          }). Será sincronizado ao reconectar.`,
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegisterEntry = async () => {
    let photo = capturedPhoto;
    if (!photo && cameraRef.current) {
      photo = cameraRef.current.capturePhoto();
      if (photo) {
        setCapturedPhoto(photo);
      }
    }
    await submitEntry(photo, form.paymentStatus);
  };

  const handleCheckout = async (targetBike?: BikeRecord) => {
    const target = targetBike || selectedBike;
    if (!target || target.status !== 'Guardada') return;
    setIsSubmitting(true);
    try {
      if (navigator.onLine && !target.id.startsWith('offline-')) {
        const res = await fetch(`/api/bikes/${target.id}/checkout`, {
          method: 'POST',
          headers: authHeaders,
          credentials: 'include',
          body: JSON.stringify({ markPaid: true }),
        });
        if (res.status === 401) {
          onExitOperator();
          return;
        }
        if (!res.ok) throw new Error('Erro ao registrar saída');
        const updated = (await res.json()) as BikeRecord;
        const nextList = bikes.map((b) => (b.id === updated.id ? updated : b));
        setBikes(nextList);
        await cacheBikes(nextList);
        setSelectedBikeId(updated.id);
        setReceiptBike(updated);
        showToast('ok', `Saída registrada para ${updated.serialNumber}`);
      } else {
        const now = new Date();
        const updated: BikeRecord = {
          ...target,
          status: 'Retirada',
          paymentStatus: 'Pago',
          exitDate: getTodayYMD(),
          exitTime: now.toTimeString().slice(0, 8),
          exitIso: now.toISOString(),
          updatedAt: now.toISOString(),
          pendingSync: true,
        };
        await queueOfflineCheckout(
          { idOrSerial: target.serialNumber, markPaid: true, timestamp: now.toISOString() },
          updated,
        );
        setBikes(bikes.map((b) => (b.id === target.id ? updated : b)));
        setPendingSyncCount((c) => c + 1);
        setSyncState('pending');
        setSelectedBikeId(updated.id);
        setReceiptBike(updated);
        showToast('info', `Saída salva offline para ${updated.serialNumber}`);
      }
    } catch {
      showToast('err', 'Falha ao registrar saída da bicicleta.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQrScanned = useCallback(
    (rawCode: string) => {
      const code = rawCode.trim().toUpperCase();
      const match = bikes.find(
        (b) => b.serialNumber.toUpperCase() === code || b.id.toUpperCase() === code,
      );
      if (!match) {
        setSerialFilter(rawCode.trim());
        showToast('info', `QR lido (${rawCode}) não encontrado na lista local.`);
        return;
      }
      handleSelectBike(match);
      if (match.status === 'Guardada') {
        void handleCheckout(match);
      } else {
        setReceiptBike(match);
        showToast('info', `${match.serialNumber} já foi retirada.`);
      }
    },
    [bikes, showToast],
  );

  return (
    <div className="flex flex-col min-h-screen lg:h-screen bg-slate-50 text-slate-800 lg:overflow-hidden">
      {/* Header Operacional — Sem qualquer botão ou link administrativo */}
      <header className="flex flex-wrap items-center justify-between gap-4 px-4 lg:px-6 py-3 bg-blue-900 text-white shadow-md shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center p-1 shadow-xs shrink-0">
            <img src="/icon.svg" alt="PedalPoint Logo" className="w-full h-full object-contain" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight leading-none">
              Pedal<span className="text-emerald-400">Point</span>
            </h1>
            <p className="text-[11px] text-emerald-300 font-semibold uppercase tracking-widest mt-0.5">
              Sistema Operacional
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 lg:gap-4">
          <div className="hidden sm:flex items-center gap-2">
            <span className="text-[11px] text-blue-200 font-semibold uppercase">Valor Atual:</span>
            <span className="text-base font-extrabold font-mono text-emerald-300 tabular-nums">
              {formatCurrencyBRL(settings.currentRate)}
            </span>
          </div>

          <div className="hidden sm:block h-7 w-[1px] bg-blue-700" />

          <button
            type="button"
            onClick={() => setNotificationsOpen(true)}
            title="Notificações e pagamentos pendentes"
            className="relative p-2 rounded-lg bg-blue-800/80 hover:bg-blue-700 border border-blue-700 transition-colors cursor-pointer"
          >
            <Bell className="w-4 h-4 text-white" />
            {pendingBikes.length > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 bg-amber-400 text-slate-950 text-[10px] font-extrabold rounded-full flex items-center justify-center tabular-nums">
                {pendingBikes.length}
              </span>
            )}
          </button>

          <PWAInstallButton />

          {session?.user && (
            <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 bg-blue-950/70 rounded-lg border border-blue-700/60 text-xs text-white">
              <span className="text-blue-300 font-medium text-[11px]">🖥️ Operador:</span>
              <span className="text-emerald-300 font-bold text-[11px] truncate max-w-[140px]">
                {session.user.fullName}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={onExitOperator}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 bg-rose-600/90 hover:bg-rose-600 text-white cursor-pointer shadow-xs"
            title="Sair do Sistema"
          >
            Sair
          </button>

          <div className="flex items-center gap-1.5 text-xs font-mono uppercase">
            {isOnline ? (
              <>
                <span className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse" />
                <span className="text-emerald-200">Online</span>
              </>
            ) : (
              <>
                <WifiOff className="w-3.5 h-3.5 text-amber-300" />
                <span className="text-amber-300">Offline</span>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Global Toast */}
      {toastMsg && (
        <div
          className={`fixed top-16 right-4 z-50 px-4 py-2.5 rounded-xl shadow-lg border text-xs font-bold ${
            toastMsg.type === 'ok'
              ? 'bg-emerald-600 text-white border-emerald-700'
              : toastMsg.type === 'err'
                ? 'bg-rose-600 text-white border-rose-700'
                : 'bg-blue-800 text-white border-blue-900'
          }`}
        >
          {toastMsg.text}
        </div>
      )}

      {/* Main Content: Tela Operacional de 3 Colunas */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 overflow-y-auto lg:overflow-hidden">
        <BikeListColumn
          bikes={filteredBikes}
          loading={loading}
          selectedId={selectedBikeId}
          onSelectBike={handleSelectBike}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          serialFilter={serialFilter}
          onSerialFilterChange={setSerialFilter}
          dateFilter={dateFilter}
          onDateFilterChange={setDateFilter}
          statusFilter={statusFilter}
          onStatusFilterChange={setStatusFilter}
          pendingAlertHours={settings.pendingAlertHours}
        />

        <CameraColumn
          ref={cameraRef}
          capturedPhoto={capturedPhoto}
          onCapturePhoto={setCapturedPhoto}
          onCaptureAndRegister={(photo) => void submitEntry(photo, 'Pendente')}
          onQrScanned={handleQrScanned}
          isSubmitting={isSubmitting}
          shortcutsDisabled={Boolean(receiptBike || notificationsOpen)}
        />

        <RegistrationColumn
          form={form}
          onChange={setForm}
          currentRate={settings.currentRate}
          selectedBike={selectedBike}
          capturedPhoto={capturedPhoto}
          onRegisterEntry={() => void handleRegisterEntry()}
          onRegisterExit={() => void handleCheckout()}
          onClearForm={handleClearForm}
          onOpenReceipt={setReceiptBike}
          isSubmitting={isSubmitting}
          errorMsg={formError}
          shortcutsDisabled={Boolean(receiptBike || notificationsOpen)}
        />
      </main>

      {/* Footer Bar: Ocupação e Sincronização */}
      <footer className="bg-white border-t border-slate-200 px-4 lg:px-6 py-2 flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div className="flex flex-wrap items-center gap-6 lg:gap-8">
          <div className="flex flex-col">
            <span className="text-[10px] text-slate-400 font-bold uppercase">Ocupação Atual</span>
            <div className="flex items-center gap-2">
              <div className="w-24 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-blue-600 to-emerald-500 rounded-full transition-all"
                  style={{ width: `${metrics.occupancyPct}%` }}
                />
              </div>
              <span className="text-xs font-bold font-mono tabular-nums text-slate-800">
                {metrics.parked}/{settings.maxCapacity}
              </span>
            </div>
          </div>

          <div className="flex flex-col">
            <span className="text-[10px] text-slate-400 font-bold uppercase">Entradas Hoje</span>
            <span className="text-xs font-bold font-mono text-emerald-600 tabular-nums">
              {formatCurrencyBRL(metrics.todayRevenue)}
            </span>
          </div>

          <div className="flex flex-col">
            <span className="text-[10px] text-slate-400 font-bold uppercase">Próximo Reajuste</span>
            <span className="text-xs font-bold text-slate-600 tabular-nums">
              {settings.autoAdjustEnabled
                ? `Jan/${settings.nextAdjustmentYear} (+ ${formatCurrencyBRL(settings.annualIncrement)})`
                : 'Reajuste Manual'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void fetchAndSync()}
            className="flex items-center gap-1.5 px-3 py-1 bg-slate-100 hover:bg-slate-200 rounded text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncState === 'syncing' ? 'animate-spin text-blue-700' : ''}`} />
            {syncState === 'synced'
              ? 'Sincronizado'
              : syncState === 'syncing'
                ? 'Sincronizando...'
                : syncState === 'pending'
                  ? `Pendente (${pendingSyncCount})`
                  : 'Modo Offline (Cache Local)'}
          </button>
          <span className="text-[11px] text-slate-400 font-mono hidden sm:inline">
            PedalPoint PWA
          </span>
        </div>
      </footer>

      <ReceiptModal bike={receiptBike} onClose={() => setReceiptBike(null)} />

      <NotificationsDrawer
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        pendingBikes={pendingBikes}
        notificationPermission={notificationPermission}
        onRequestPermission={() => void handleRequestNotificationPermission()}
        onSelectBike={(bike) => handleSelectBike(bike)}
        onTriggerTestPush={() =>
          sendPushNotification(
            'Alerta PedalPoint — Pagamentos Pendentes',
            pendingBikes.length > 0
              ? `${pendingBikes.length} bicicleta(s) aguardando quitação. Ex: ${pendingBikes[0].serialNumber} (${pendingBikes[0].clientName}).`
              : 'Nenhuma pendência no momento.',
          )
        }
      />
    </div>
  );
}
