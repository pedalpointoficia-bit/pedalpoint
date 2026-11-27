import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Database,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  KeyRound,
  LogOut,
  Plus,
  RefreshCw,
  Save,
  Settings,
  ShieldCheck,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type {
  AdminStats,
  AuditLogEntry,
  AuthSession,
  BikeRecord,
  PricingSettings,
  UserAccount,
  UserPermissions,
  UserRole,
} from '../types';
import { formatCurrencyBRL, formatDateBR } from '../lib/formatters';
import { downloadAdminReportPdf } from '../lib/pdfExport';
import { AnimatedDeleteButton } from './AnimatedDeleteButton';

interface AdminPanelProps {
  session: AuthSession | null;
  onSetSession: (session: AuthSession | null) => void;
  onExitAdmin: () => void;
  bikes: BikeRecord[];
  settings: PricingSettings;
  onDataRefresh: () => Promise<void>;
  onOpenReceipt: (bike: BikeRecord) => void;
}

type AdminTab = 'dashboard' | 'records' | 'pricing' | 'users' | 'backup';

const ROLE_DEFAULT_PERMS: Record<UserRole, UserPermissions> = {
  admin: {
    editRecords: true,
    deleteRecords: true,
    editPricing: true,
    manageUsers: true,
    backupRestore: true,
    viewReports: true,
  },
  gerente: {
    editRecords: true,
    deleteRecords: false,
    editPricing: true,
    manageUsers: false,
    backupRestore: false,
    viewReports: true,
  },
  operador: {
    editRecords: false,
    deleteRecords: false,
    editPricing: false,
    manageUsers: false,
    backupRestore: false,
    viewReports: true,
  },
};

export const AdminPanel: React.FC<AdminPanelProps> = ({
  session,
  onSetSession,
  onExitAdmin,
  bikes,
  settings,
  onDataRefresh,
  onOpenReceipt,
}) => {
  const [needsSetup, setNeedsSetup] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [loginUsername, setLoginUsername] = useState('admin');
  const [loginPassword, setLoginPassword] = useState('');
  const [setupFullName, setSetupFullName] = useState('Administrador PedalPoint');
  const [setupConfirmPassword, setSetupConfirmPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Records tab filter & edit modal
  const [recordSearch, setRecordSearch] = useState('');
  const [editingBike, setEditingBike] = useState<BikeRecord | null>(null);
  const deletedAllCountRef = useRef(0);

  // Pricing form state
  const [pricingForm, setPricingForm] = useState({
    baseRate: String(settings.baseRate),
    baseYear: String(settings.baseYear),
    annualIncrement: String(settings.annualIncrement),
    adjustmentIntervalYears: String(settings.adjustmentIntervalYears),
    autoAdjustEnabled: settings.autoAdjustEnabled,
    manualOverrideRate: settings.manualOverrideRate !== null ? String(settings.manualOverrideRate) : '',
    maxCapacity: String(settings.maxCapacity),
    pendingAlertHours: String(settings.pendingAlertHours),
  });

  // New user form state
  const [newUserForm, setNewUserForm] = useState({
    username: '',
    fullName: '',
    password: '',
    role: 'operador' as UserRole,
    permissions: { ...ROLE_DEFAULT_PERMS.operador },
  });

  useEffect(() => {
    setPricingForm({
      baseRate: String(settings.baseRate),
      baseYear: String(settings.baseYear),
      annualIncrement: String(settings.annualIncrement),
      adjustmentIntervalYears: String(settings.adjustmentIntervalYears),
      autoAdjustEnabled: settings.autoAdjustEnabled,
      manualOverrideRate: settings.manualOverrideRate !== null ? String(settings.manualOverrideRate) : '',
      maxCapacity: String(settings.maxCapacity),
      pendingAlertHours: String(settings.pendingAlertHours),
    });
  }, [settings]);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/status')
      .then((r) => r.json())
      .then((data: { needsSetup?: boolean }) => {
        if (active) setNeedsSetup(Boolean(data.needsSetup));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setAuthLoading(false);
      });
    return () => {
      active = false;
    };
  }, [session]);

  const authHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      ...(session ? { Authorization: `Bearer ${session.token}` } : {}),
    }),
    [session],
  );

  const loadAdminData = useCallback(async () => {
    if (!session) return;
    try {
      const [statsRes, logsRes] = await Promise.all([
        fetch('/api/admin/stats', { headers: authHeaders }),
        fetch('/api/admin/audit-logs', { headers: authHeaders }),
      ]);
      if (statsRes.status === 401) {
        onSetSession(null);
        return;
      }
      if (statsRes.ok) setStats((await statsRes.json()) as AdminStats);
      if (logsRes.ok) setAuditLogs((await logsRes.json()) as AuditLogEntry[]);

      if (session.user.role === 'admin' || session.user.permissions.manageUsers) {
        const usersRes = await fetch('/api/admin/users', { headers: authHeaders });
        if (usersRes.ok) setUsers((await usersRes.json()) as UserAccount[]);
      }
    } catch {
      // ignore offline
    }
  }, [session, authHeaders, onSetSession]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData, bikes]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: loginUsername, password: loginPassword }),
      });
      const data = (await res.json()) as AuthSession & { error?: string };
      if (!res.ok) {
        setAuthError(data.error || 'Falha na autenticação.');
        return;
      }
      if (data.user.role !== 'admin' && data.user.role !== 'gerente') {
        setAuthError(
          'Esta conta possui permissão apenas de Operador e não pode acessar o Painel Administrativo. Use as credenciais de Administrador criadas pelo dono.',
        );
        return;
      }
      onSetSession({ token: data.token, user: data.user });
      setLoginPassword('');
    } catch {
      setAuthError('Sem conexão com o servidor para autenticar.');
    }
  };

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (loginPassword.length < 6) {
      setAuthError('A senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (loginPassword !== setupConfirmPassword) {
      setAuthError('As senhas não conferem.');
      return;
    }
    try {
      const res = await fetch('/api/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: loginUsername,
          fullName: setupFullName,
          password: loginPassword,
        }),
      });
      const data = (await res.json()) as AuthSession & { error?: string };
      if (!res.ok) {
        setAuthError(data.error || 'Não foi possível criar o administrador.');
        return;
      }
      setNeedsSetup(false);
      onSetSession({ token: data.token, user: data.user });
      setLoginPassword('');
      setSetupConfirmPassword('');
    } catch {
      setAuthError('Erro de conexão ao configurar administrador.');
    }
  };

  const showMsg = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => setFeedback(null), 4000);
  };

  const handleSavePricing = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/settings', {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({
        baseRate: Number(pricingForm.baseRate),
        baseYear: Number(pricingForm.baseYear),
        annualIncrement: Number(pricingForm.annualIncrement),
        adjustmentIntervalYears: Number(pricingForm.adjustmentIntervalYears),
        autoAdjustEnabled: pricingForm.autoAdjustEnabled,
        manualOverrideRate:
          pricingForm.manualOverrideRate.trim() === '' ? null : Number(pricingForm.manualOverrideRate),
        maxCapacity: Number(pricingForm.maxCapacity),
        pendingAlertHours: Number(pricingForm.pendingAlertHours),
      }),
    });
    if (res.ok) {
      await onDataRefresh();
      await loadAdminData();
      showMsg('ok', 'Configurações de tarifa e capacidade atualizadas com sucesso.');
    } else {
      const data = (await res.json()) as { error?: string };
      showMsg('err', data.error || 'Erro ao salvar configurações.');
    }
  };

  const handleSaveEditedBike = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBike) return;
    const res = await fetch(`/api/admin/bikes/${editingBike.id}`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({
        clientName: editingBike.clientName,
        clientPhone: editingBike.clientPhone,
        bikeModel: editingBike.bikeModel,
        bikeColor: editingBike.bikeColor,
        notes: editingBike.notes,
        status: editingBike.status,
        feeCharged: Number(editingBike.feeCharged),
        paymentStatus: editingBike.paymentStatus,
      }),
    });
    if (res.ok) {
      setEditingBike(null);
      await onDataRefresh();
      await loadAdminData();
      showMsg('ok', 'Registro atualizado com sucesso.');
    } else {
      const data = (await res.json()) as { error?: string };
      showMsg('err', data.error || 'Sem permissão ou erro ao editar.');
    }
  };

  const handleDeleteBike = async (bike: BikeRecord): Promise<boolean> => {
    try {
      const res = await fetch(`/api/admin/bikes/${bike.id}`, {
        method: 'DELETE',
        headers: authHeaders,
      });
      if (res.ok) {
        return true;
      }
      const data = (await res.json()) as { error?: string };
      showMsg('err', data.error || 'Não foi possível excluir o registro.');
      return false;
    } catch {
      showMsg('err', 'Erro de conexão ao excluir registro.');
      return false;
    }
  };

  const handleDeleteAllBikes = async (): Promise<boolean> => {
    try {
      const res = await fetch('/api/admin/bikes', {
        method: 'DELETE',
        headers: authHeaders,
      });
      if (res.ok) {
        const data = (await res.json()) as { deletedCount?: number };
        deletedAllCountRef.current = data.deletedCount ?? 0;
        return true;
      }
      const data = (await res.json()) as { error?: string };
      showMsg('err', data.error || 'Não foi possível excluir todos os registros.');
      return false;
    } catch {
      showMsg('err', 'Erro de conexão ao excluir registros.');
      return false;
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/users', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify(newUserForm),
    });
    if (res.ok) {
      setNewUserForm({
        username: '',
        fullName: '',
        password: '',
        role: 'operador',
        permissions: { ...ROLE_DEFAULT_PERMS.operador },
      });
      await loadAdminData();
      showMsg('ok', 'Usuário criado com sucesso.');
    } else {
      const data = (await res.json()) as { error?: string };
      showMsg('err', data.error || 'Erro ao criar usuário.');
    }
  };

  const handleToggleUserPerm = async (user: UserAccount, permKey: keyof UserPermissions) => {
    const nextPerms = { ...user.permissions, [permKey]: !user.permissions[permKey] };
    const res = await fetch(`/api/admin/users/${user.id}`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ permissions: nextPerms }),
    });
    if (res.ok) {
      await loadAdminData();
    } else {
      const data = (await res.json()) as { error?: string };
      showMsg('err', data.error || 'Erro ao atualizar permissão.');
    }
  };

  const handleToggleUserActive = async (user: UserAccount) => {
    const res = await fetch(`/api/admin/users/${user.id}`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ active: !user.active }),
    });
    if (res.ok) {
      await loadAdminData();
    }
  };

  const handleDownloadBackup = async () => {
    const res = await fetch('/api/admin/backup', { headers: authHeaders });
    if (!res.ok) {
      showMsg('err', 'Sem permissão para exportar backup.');
      return;
    }
    const data = await res.json();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pedalpoint-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    await loadAdminData();
    showMsg('ok', 'Backup exportado com sucesso.');
  };

  const handleRestoreBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await fetch('/api/admin/restore', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify(parsed),
      });
      const data = (await res.json()) as { restoredBikes?: number; error?: string };
      if (res.ok) {
        await onDataRefresh();
        await loadAdminData();
        showMsg('ok', `Backup restaurado (${data.restoredBikes ?? 0} registros de bicicletas).`);
      } else {
        showMsg('err', data.error || 'Erro ao restaurar backup.');
      }
    } catch {
      showMsg('err', 'Arquivo JSON inválido.');
    }
    e.target.value = '';
  };

  const handleExportCsv = () => {
    const header = 'Serie,Cliente,Telefone,Modelo,Cor,EntradaData,EntradaHora,SaidaData,SaidaHora,Status,Valor,Pagamento\n';
    const rows = bikes
      .map((b) =>
        [
          b.serialNumber,
          `"${b.clientName.replace(/"/g, '""')}"`,
          `"${b.clientPhone}"`,
          `"${b.bikeModel.replace(/"/g, '""')}"`,
          `"${b.bikeColor.replace(/"/g, '""')}"`,
          b.entryDate,
          b.entryTime,
          b.exitDate || '',
          b.exitTime || '',
          b.status,
          b.feeCharged.toFixed(2),
          b.paymentStatus,
        ].join(','),
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pedalpoint-registros-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredBikes = useMemo(() => {
    const q = recordSearch.trim().toLowerCase();
    if (!q) return bikes;
    return bikes.filter(
      (b) =>
        b.serialNumber.toLowerCase().includes(q) ||
        b.clientName.toLowerCase().includes(q) ||
        b.bikeModel.toLowerCase().includes(q) ||
        b.clientPhone.toLowerCase().includes(q),
    );
  }, [bikes, recordSearch]);

  const projectionYears = useMemo(() => {
    const baseR = Number(pricingForm.baseRate) || 3;
    const baseY = Number(pricingForm.baseYear) || 2026;
    const inc = Number(pricingForm.annualIncrement) || 0.5;
    const interval = Math.max(1, Number(pricingForm.adjustmentIntervalYears) || 1);
    return Array.from({ length: 5 }, (_, idx) => {
      const yr = baseY + idx;
      const steps = pricingForm.autoAdjustEnabled ? Math.floor((yr - baseY) / interval) : 0;
      return { year: yr, rate: Number((baseR + steps * inc).toFixed(2)) };
    });
  }, [pricingForm]);

  const isAuthorizedAdmin = Boolean(
    session && (session.user.role === 'admin' || session.user.role === 'gerente'),
  );

  // --- Unauthenticated Login / Operator Trying to Access Admin View ---
  if (!session || !isAuthorizedAdmin) {
    return (
      <div className="flex-1 flex items-center justify-center p-6 bg-slate-100">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
          <div className="bg-blue-900 px-6 py-5 text-white flex items-center justify-between">
            <div className="flex items-center gap-3">
              <img src="/icon.svg" alt="PedalPoint" className="w-10 h-10 bg-white rounded-lg p-1" />
              <div>
                <h2 className="text-base font-extrabold">Painel Administrativo</h2>
                <p className="text-xs text-emerald-300 font-medium">
                  {needsSetup ? 'Configuração Inicial Segura' : 'Acesso Restrito · PedalPoint'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onExitAdmin}
              className="text-xs font-semibold text-blue-200 hover:text-white flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Voltar
            </button>
          </div>

          {authLoading ? (
            <div className="p-8 text-center text-sm text-slate-500">Verificando credenciais...</div>
          ) : (
            <form onSubmit={needsSetup ? handleSetupSubmit : handleLoginSubmit} className="p-6 space-y-4">
              {needsSetup && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                  <strong>Primeiro acesso detectado:</strong> Defina o usuário e a senha do administrador principal para proteger o painel.
                </div>
              )}

              {session && session.user.role === 'operador' && !needsSetup && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900 space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-amber-950">
                    <span>🔒</span> Acesso Restrito ao Painel Administrativo
                  </div>
                  <p>
                    Você está conectado como operador: <strong>{session.user.fullName} (@{session.user.username})</strong>.
                  </p>
                  <p className="text-amber-800">
                    Para acessar este painel, informe o login e a senha de <strong>Administrador</strong> criado pelo dono.
                  </p>
                </div>
              )}

              {authError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
                  {authError}
                </div>
              )}

              {needsSetup && (
                <div>
                  <label className="text-xs font-bold text-slate-600 uppercase block mb-1">
                    Nome Completo
                  </label>
                  <input
                    type="text"
                    required
                    value={setupFullName}
                    onChange={(e) => setSetupFullName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
              )}

              <div>
                <label className="text-xs font-bold text-slate-600 uppercase block mb-1">
                  Usuário
                </label>
                <input
                  type="text"
                  required
                  value={loginUsername}
                  onChange={(e) => setLoginUsername(e.target.value)}
                  placeholder="admin"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-600 uppercase block mb-1">
                  Senha
                </label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              {needsSetup && (
                <div>
                  <label className="text-xs font-bold text-slate-600 uppercase block mb-1">
                    Confirmar Senha
                  </label>
                  <input
                    type="password"
                    required
                    value={setupConfirmPassword}
                    onChange={(e) => setSetupConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
              )}

              <button
                type="submit"
                className="w-full py-2.5 bg-blue-800 hover:bg-blue-900 text-white text-sm font-bold rounded-lg shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                {needsSetup ? 'Criar Administrador e Entrar' : 'Entrar no Painel'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const canEditRecords = session.user.role === 'admin' || session.user.permissions.editRecords;
  const canDeleteRecords = session.user.role === 'admin' || session.user.permissions.deleteRecords;
  const canEditPricing = session.user.role === 'admin' || session.user.permissions.editPricing;
  const canManageUsers = session.user.role === 'admin' || session.user.permissions.manageUsers;
  const canBackupRestore = session.user.role === 'admin' || session.user.permissions.backupRestore;

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-slate-50">
      {/* Sub-navigation Bar */}
      <div className="bg-white border-b border-slate-200 px-4 lg:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={onExitAdmin}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Tela Operacional
          </button>

          <div className="h-5 w-[1px] bg-slate-200 mx-1" />

          {(
            [
              { id: 'dashboard', label: 'Dashboard e Ocupação', icon: BarChart3, show: true },
              { id: 'records', label: 'Registros', icon: FileText, show: true },
              { id: 'pricing', label: 'Tarifas e Reajuste', icon: Settings, show: canEditPricing },
              { id: 'users', label: 'Usuários e Permissões', icon: Users, show: canManageUsers },
              { id: 'backup', label: 'Backup e Auditoria', icon: Database, show: true },
            ] as const
          )
            .filter((t) => t.show)
            .map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    activeTab === tab.id
                      ? 'bg-blue-900 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-600">
            <strong className="text-slate-900">{session.user.fullName}</strong> ·{' '}
            <span className="uppercase font-mono text-blue-700">{session.user.role}</span>
          </span>
          <button
            type="button"
            onClick={() => onSetSession(null)}
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50 rounded-lg border border-rose-200 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sair
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`mx-6 mt-3 px-4 py-2.5 rounded-lg text-xs font-semibold border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Content Viewport */}
      <div className="flex-1 overflow-y-auto p-4 lg:p-6 space-y-6">
        {/* TAB 1: DASHBOARD & OCCUPANCY */}
        {activeTab === 'dashboard' && !stats && (
          <div className="py-12 text-center text-sm text-slate-500">
            Carregando indicadores do painel administrativo...
          </div>
        )}
        {activeTab === 'dashboard' && stats && (
          <div className="space-y-6 max-w-7xl mx-auto">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  Visão Geral e Ocupação em Tempo Real
                </h2>
                <p className="text-xs text-slate-500">
                  Indicadores financeiros consolidados e fluxo operacional do bicicletário
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void loadAdminData()}
                  className="flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-xs font-bold text-slate-700 rounded-lg cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Atualizar
                </button>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-xs font-bold text-slate-700 rounded-lg cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                  Exportar CSV
                </button>
                <button
                  type="button"
                  onClick={() => downloadAdminReportPdf(stats, bikes)}
                  className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg shadow-xs cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Exportar Relatório PDF
                </button>
              </div>
            </div>

            {/* 6 KPI Grid */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                <p className="text-[11px] font-bold text-slate-500 uppercase">Guardadas Agora</p>
                <p className="text-2xl font-extrabold text-blue-800 mt-1 tabular-nums">
                  {stats.totalParked}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                  de {stats.maxCapacity} vagas ({stats.occupancyRate}%)
                </p>
              </div>

              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                <p className="text-[11px] font-bold text-slate-500 uppercase">Total Retiradas</p>
                <p className="text-2xl font-extrabold text-slate-800 mt-1 tabular-nums">
                  {stats.totalExited}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                  {stats.totalAllTime} registros totais
                </p>
              </div>

              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                <p className="text-[11px] font-bold text-slate-500 uppercase">Faturamento Hoje</p>
                <p className="text-2xl font-extrabold text-emerald-600 mt-1 tabular-nums">
                  {formatCurrencyBRL(stats.dailyRevenue)}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">Receita diária</p>
              </div>

              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                <p className="text-[11px] font-bold text-slate-500 uppercase">Faturamento Mensal</p>
                <p className="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">
                  {formatCurrencyBRL(stats.monthlyRevenue)}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">Mês corrente</p>
              </div>

              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                <p className="text-[11px] font-bold text-slate-500 uppercase">Faturamento Anual</p>
                <p className="text-2xl font-extrabold text-blue-900 mt-1 tabular-nums">
                  {formatCurrencyBRL(stats.annualRevenue)}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">Acumulado no ano</p>
              </div>

              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                <p className="text-[11px] font-bold text-slate-500 uppercase">Pendentes</p>
                <p className="text-2xl font-extrabold text-amber-600 mt-1 tabular-nums">
                  {stats.pendingPaymentsCount}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                  {formatCurrencyBRL(stats.pendingPaymentsAmount)}
                </p>
              </div>
            </div>

            {/* Occupancy & Revenue Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Ocupação e Fluxo por Hora (Hoje)</h3>
                    <p className="text-xs text-slate-500">Entradas (azul) e saídas (verde) registradas</p>
                  </div>
                  <span className="text-xs font-mono font-bold text-blue-700 tabular-nums">
                    {stats.occupancyRate}% ocupado
                  </span>
                </div>
                <div className="h-44 flex items-end gap-1.5 pt-4 border-b border-slate-200">
                  {stats.hourlyOccupancy.map((h) => {
                    const maxVal = Math.max(
                      1,
                      ...stats.hourlyOccupancy.map((x) => Math.max(x.entries, x.exits)),
                    );
                    const entryH = Math.round((h.entries / maxVal) * 100);
                    const exitH = Math.round((h.exits / maxVal) * 100);
                    return (
                      <div key={h.hour} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                        <div className="w-full flex items-end justify-center gap-0.5 h-32">
                          <div
                            style={{ height: `${Math.max(4, entryH)}%` }}
                            title={`${h.hour}: ${h.entries} entradas`}
                            className="w-2 bg-blue-600 rounded-t-xs transition-all"
                          />
                          <div
                            style={{ height: `${Math.max(4, exitH)}%` }}
                            title={`${h.hour}: ${h.exits} saídas`}
                            className="w-2 bg-emerald-500 rounded-t-xs transition-all"
                          />
                        </div>
                        <span className="text-[9px] font-mono text-slate-500">{h.hour}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Receita dos Últimos Dias</h3>
                    <p className="text-xs text-slate-500">Faturamento consolidado por data de entrada</p>
                  </div>
                </div>
                {stats.dailyRevenueSeries.length === 0 ? (
                  <div className="h-44 flex items-center justify-center text-xs text-slate-400">
                    Ainda não há histórico diário suficiente para exibir o gráfico.
                  </div>
                ) : (
                  <div className="h-44 flex items-end gap-2 pt-4 border-b border-slate-200">
                    {stats.dailyRevenueSeries.map((d) => {
                      const maxRev = Math.max(1, ...stats.dailyRevenueSeries.map((x) => x.revenue));
                      const barH = Math.round((d.revenue / maxRev) * 100);
                      return (
                        <div key={d.date} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                          <span className="text-[9px] font-mono text-slate-600 tabular-nums">
                            {formatCurrencyBRL(d.revenue).replace('R$', '')}
                          </span>
                          <div
                            style={{ height: `${Math.max(8, barH)}%` }}
                            title={`${formatDateBR(d.date)}: ${formatCurrencyBRL(d.revenue)} (${d.count} bikes)`}
                            className="w-full max-w-[28px] bg-gradient-to-t from-blue-800 to-emerald-500 rounded-t-md"
                          />
                          <span className="text-[9px] font-mono text-slate-500">
                            {formatDateBR(d.date).slice(0, 5)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: RECORDS MANAGEMENT */}
        {activeTab === 'records' && (
          <div className="max-w-7xl mx-auto bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
              <h2 className="text-sm font-bold text-slate-800">
                Gerenciamento de Registros ({filteredBikes.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  type="text"
                  value={recordSearch}
                  onChange={(e) => setRecordSearch(e.target.value)}
                  placeholder="Buscar série, cliente ou modelo..."
                  className="px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none w-72"
                />
                {canDeleteRecords && bikes.length > 0 && (
                  <AnimatedDeleteButton
                    label={`Excluir Todos (${bikes.length})`}
                    size="md"
                    tone="solid"
                    onConfirm={handleDeleteAllBikes}
                    onSuccessAfterAnimation={async () => {
                      setEditingBike(null);
                      await onDataRefresh();
                      await loadAdminData();
                      showMsg('ok', `${deletedAllCountRef.current} registro(s) excluído(s) com sucesso.`);
                    }}
                  />
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 uppercase font-bold border-b border-slate-200">
                    <th className="py-2.5 px-3">Série</th>
                    <th className="py-2.5 px-3">Cliente</th>
                    <th className="py-2.5 px-3">Bicicleta</th>
                    <th className="py-2.5 px-3">Entrada</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Valor</th>
                    <th className="py-2.5 px-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredBikes.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-mono font-bold text-blue-800 whitespace-nowrap">
                        {b.serialNumber}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">{b.clientName}</div>
                        <div className="text-slate-500 font-mono">{b.clientPhone}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-800">{b.bikeModel}</div>
                        <div className="text-slate-500">{b.bikeColor}</div>
                      </td>
                      <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">
                        <div>{formatDateBR(b.entryDate)}</div>
                        <div className="text-slate-500">{b.entryTime}</div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`font-bold ${
                            b.status === 'Guardada' ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          {b.status}
                        </span>
                        <span className="text-slate-400 mx-1">·</span>
                        <span
                          className={`font-semibold ${
                            b.paymentStatus === 'Pendente' ? 'text-amber-700' : 'text-slate-600'
                          }`}
                        >
                          {b.paymentStatus}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums">
                        {formatCurrencyBRL(b.feeCharged)}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenReceipt(b)}
                            className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded cursor-pointer"
                          >
                            Comprovante
                          </button>
                          {canEditRecords && (
                            <button
                              type="button"
                              onClick={() => setEditingBike({ ...b })}
                              className="p-1.5 text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                              title="Editar registro"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDeleteRecords && (
                            <AnimatedDeleteButton
                              label="Excluir"
                              size="xs"
                              tone="soft"
                              onConfirm={() => handleDeleteBike(b)}
                              onSuccessAfterAnimation={async () => {
                                await onDataRefresh();
                                await loadAdminData();
                                showMsg('ok', `Registro ${b.serialNumber} removido.`);
                              }}
                            />
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredBikes.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        Nenhum registro encontrado.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: PRICING & ANNUAL ADJUSTMENT */}
        {activeTab === 'pricing' && (
          <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={handleSavePricing}
              className="lg:col-span-2 bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4"
            >
              <h2 className="text-base font-extrabold text-slate-900">
                Configuração de Tarifas, Reajuste Anual e Capacidade
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-600 uppercase block mb-1">
                    Valor Base Inicial (R$)
                  </label>
                  <input
                    type="number"
                    step="0.10"
                    min="0"
                    value={pricingForm.baseRate}
                    onChange={(e) => setPricingForm({ ...pricingForm, baseRate: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600 uppercase block mb-1">
                    Ano Base
                  </label>
                  <input
                    type="number"
                    min="2020"
                    value={pricingForm.baseYear}
                    onChange={(e) => setPricingForm({ ...pricingForm, baseYear: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600 uppercase block mb-1">
                    Acréscimo no Reajuste (R$)
                  </label>
                  <input
                    type="number"
                    step="0.10"
                    min="0"
                    value={pricingForm.annualIncrement}
                    onChange={(e) => setPricingForm({ ...pricingForm, annualIncrement: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600 uppercase block mb-1">
                    Intervalo de Reajuste (Anos)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={pricingForm.adjustmentIntervalYears}
                    onChange={(e) =>
                      setPricingForm({ ...pricingForm, adjustmentIntervalYears: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600 uppercase block mb-1">
                    Valor Manual Atual (Opcional)
                  </label>
                  <input
                    type="number"
                    step="0.10"
                    min="0"
                    placeholder="Deixe vazio para cálculo automático"
                    value={pricingForm.manualOverrideRate}
                    onChange={(e) => setPricingForm({ ...pricingForm, manualOverrideRate: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600 uppercase block mb-1">
                    Capacidade Máxima (Vagas)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={pricingForm.maxCapacity}
                    onChange={(e) => setPricingForm({ ...pricingForm, maxCapacity: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100">
                <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pricingForm.autoAdjustEnabled}
                    onChange={(e) =>
                      setPricingForm({ ...pricingForm, autoAdjustEnabled: e.target.checked })
                    }
                    className="w-4 h-4 accent-blue-700"
                  />
                  Ativar reajuste automático anual
                </label>

                <div className="flex items-center gap-2">
                  <label className="text-xs font-bold text-slate-500 uppercase">Alerta Pendência (h):</label>
                  <input
                    type="number"
                    min="1"
                    value={pricingForm.pendingAlertHours}
                    onChange={(e) => setPricingForm({ ...pricingForm, pendingAlertHours: e.target.value })}
                    className="w-20 px-2.5 py-1.5 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="px-5 py-2.5 bg-blue-800 hover:bg-blue-900 text-white text-xs font-bold rounded-lg uppercase tracking-wider flex items-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                Salvar Configurações
              </button>
            </form>

            {/* Live Annual Projection Card */}
            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
              <h3 className="text-sm font-extrabold text-slate-900">Projeção de Reajuste Anual</h3>
              <p className="text-xs text-slate-500">
                Regra configurada: acréscimo automático a cada {pricingForm.adjustmentIntervalYears} ano(s).
              </p>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                {projectionYears.map((item) => (
                  <div key={item.year} className="flex items-center justify-between px-3.5 py-2.5 text-sm">
                    <span className="font-mono font-bold text-slate-700">{item.year}</span>
                    <span className="font-mono font-bold text-emerald-700 tabular-nums">
                      {formatCurrencyBRL(item.rate)}
                    </span>
                  </div>
                ))}
              </div>
              {pricingForm.manualOverrideRate.trim() !== '' && (
                <p className="text-xs font-semibold text-amber-700 bg-amber-50 p-2.5 rounded-lg border border-amber-200">
                  Valor manual ativo: {formatCurrencyBRL(Number(pricingForm.manualOverrideRate))}. Limpe o campo manual para retornar ao cálculo automático.
                </p>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: USERS & RBAC PERMISSIONS */}
        {activeTab === 'users' && (
          <div className="max-w-6xl mx-auto space-y-6">
            <form
              onSubmit={handleCreateUser}
              className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4"
            >
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Plus className="w-4 h-4 text-emerald-600" />
                Cadastrar Novo Usuário e Permissões
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Usuário (ex: operador1)"
                  value={newUserForm.username}
                  onChange={(e) => setNewUserForm({ ...newUserForm, username: e.target.value })}
                  className="px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  required
                  placeholder="Nome completo"
                  value={newUserForm.fullName}
                  onChange={(e) => setNewUserForm({ ...newUserForm, fullName: e.target.value })}
                  className="px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="Senha (mín. 6 dígitos)"
                  value={newUserForm.password}
                  onChange={(e) => setNewUserForm({ ...newUserForm, password: e.target.value })}
                  className="px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                />
                <select
                  value={newUserForm.role}
                  onChange={(e) => {
                    const role = e.target.value as UserRole;
                    setNewUserForm({
                      ...newUserForm,
                      role,
                      permissions: { ...ROLE_DEFAULT_PERMS[role] },
                    });
                  }}
                  className="px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                >
                  <option value="operador">Operador</option>
                  <option value="gerente">Gerente</option>
                  <option value="admin">Administrador</option>
                </select>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-3 text-xs font-medium text-slate-700">
                  {(
                    [
                      ['viewReports', 'Ver Relatórios'],
                      ['editRecords', 'Editar Registros'],
                      ['deleteRecords', 'Excluir Registros'],
                      ['editPricing', 'Alterar Tarifas'],
                      ['manageUsers', 'Gerenciar Usuários'],
                      ['backupRestore', 'Backup/Restauração'],
                    ] as const
                  ).map(([k, label]) => (
                    <label key={k} className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newUserForm.permissions[k]}
                        onChange={(e) =>
                          setNewUserForm({
                            ...newUserForm,
                            permissions: { ...newUserForm.permissions, [k]: e.target.checked },
                          })
                        }
                        className="accent-blue-700"
                      />
                      {label}
                    </label>
                  ))}
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg cursor-pointer"
                >
                  Criar Usuário
                </button>
              </div>
            </form>

            <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 uppercase font-bold border-b border-slate-200">
                    <th className="py-2.5 px-3">Usuário</th>
                    <th className="py-2.5 px-3">Perfil</th>
                    <th className="py-2.5 px-3 text-center">Editar</th>
                    <th className="py-2.5 px-3 text-center">Excluir</th>
                    <th className="py-2.5 px-3 text-center">Tarifas</th>
                    <th className="py-2.5 px-3 text-center">Usuários</th>
                    <th className="py-2.5 px-3 text-center">Backup</th>
                    <th className="py-2.5 px-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-slate-900">{u.fullName}</div>
                        <div className="font-mono text-slate-500">@{u.username}</div>
                      </td>
                      <td className="py-2.5 px-3 uppercase font-mono font-bold text-blue-700">
                        {u.role}
                      </td>
                      {(['editRecords', 'deleteRecords', 'editPricing', 'manageUsers', 'backupRestore'] as const).map(
                        (perm) => (
                          <td key={perm} className="py-2.5 px-3 text-center">
                            <input
                              type="checkbox"
                              checked={u.permissions[perm]}
                              disabled={u.role === 'admin'}
                              onChange={() => void handleToggleUserPerm(u, perm)}
                              className="accent-blue-700 cursor-pointer"
                            />
                          </td>
                        ),
                      )}
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => void handleToggleUserActive(u)}
                          className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                            u.active
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-slate-500 border border-slate-200'
                          }`}
                        >
                          {u.active ? 'Ativo' : 'Inativo'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 5: BACKUP & AUDIT LOGS */}
        {activeTab === 'backup' && (
          <div className="max-w-6xl mx-auto space-y-6">
            {canBackupRestore && (
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">
                    Backup e Restauração Completa do Banco de Dados
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Exporte todos os clientes, bicicletas, fotos, configurações e histórico de auditoria em arquivo JSON.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handleDownloadBackup()}
                    className="flex items-center gap-1.5 px-4 py-2 bg-blue-800 hover:bg-blue-900 text-white text-xs font-bold rounded-lg cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Fazer Backup
                  </button>
                  <label className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg cursor-pointer">
                    <Upload className="w-4 h-4" />
                    Restaurar Backup
                    <input
                      type="file"
                      accept="application/json"
                      onChange={handleRestoreBackup}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            )}

            <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-700" />
                <h3 className="text-sm font-bold text-slate-800">
                  Logs de Auditoria e Segurança ({auditLogs.length})
                </h3>
              </div>
              <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-600 uppercase font-bold border-b border-slate-200">
                      <th className="py-2 px-3">Data / Hora</th>
                      <th className="py-2 px-3">Usuário</th>
                      <th className="py-2 px-3">Ação</th>
                      <th className="py-2 px-3">Detalhes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50">
                        <td className="py-2 px-3 font-mono text-slate-500 whitespace-nowrap tabular-nums">
                          {new Date(log.timestamp).toLocaleString('pt-BR')}
                        </td>
                        <td className="py-2 px-3 font-semibold text-slate-800">{log.username}</td>
                        <td className="py-2 px-3 font-mono font-bold text-blue-700">{log.action}</td>
                        <td className="py-2 px-3 text-slate-600">{log.details}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Edit Bike Modal */}
      {editingBike && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSaveEditedBike}
            className="w-full max-w-lg bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden"
          >
            <div className="px-5 py-3.5 bg-blue-900 text-white flex items-center justify-between">
              <span className="text-sm font-bold">Editar {editingBike.serialNumber}</span>
              <button
                type="button"
                onClick={() => setEditingBike(null)}
                className="p-1 rounded hover:bg-blue-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase">Cliente</label>
                  <input
                    type="text"
                    required
                    value={editingBike.clientName}
                    onChange={(e) => setEditingBike({ ...editingBike, clientName: e.target.value })}
                    className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase">Telefone</label>
                  <input
                    type="text"
                    required
                    value={editingBike.clientPhone}
                    onChange={(e) => setEditingBike({ ...editingBike, clientPhone: e.target.value })}
                    className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase">Modelo</label>
                  <input
                    type="text"
                    required
                    value={editingBike.bikeModel}
                    onChange={(e) => setEditingBike({ ...editingBike, bikeModel: e.target.value })}
                    className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase">Cor</label>
                  <input
                    type="text"
                    required
                    value={editingBike.bikeColor}
                    onChange={(e) => setEditingBike({ ...editingBike, bikeColor: e.target.value })}
                    className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase">Status</label>
                  <select
                    value={editingBike.status}
                    onChange={(e) =>
                      setEditingBike({
                        ...editingBike,
                        status: e.target.value === 'Retirada' ? 'Retirada' : 'Guardada',
                      })
                    }
                    className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                  >
                    <option value="Guardada">Guardada</option>
                    <option value="Retirada">Retirada</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase">Valor (R$)</label>
                  <input
                    type="number"
                    step="0.10"
                    value={editingBike.feeCharged}
                    onChange={(e) =>
                      setEditingBike({ ...editingBike, feeCharged: Number(e.target.value) })
                    }
                    className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-500 uppercase">Pagamento</label>
                <select
                  value={editingBike.paymentStatus}
                  onChange={(e) =>
                    setEditingBike({
                      ...editingBike,
                      paymentStatus: e.target.value === 'Pendente' ? 'Pendente' : 'Pago',
                    })
                  }
                  className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                >
                  <option value="Pago">Pago</option>
                  <option value="Pendente">Pendente</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-500 uppercase">Observações</label>
                <textarea
                  value={editingBike.notes}
                  onChange={(e) => setEditingBike({ ...editingBike, notes: e.target.value })}
                  className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg h-20"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingBike(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 bg-white border border-slate-300 rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-bold text-white bg-blue-800 hover:bg-blue-900 rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                Salvar Alterações
              </button>
            </div>
          </form>
        </div>
      )}

    </div>
  );
};
