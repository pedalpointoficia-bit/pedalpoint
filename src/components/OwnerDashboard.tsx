import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { AdminStats, AuditLogEntry, BikeRecord, PricingSettings, UserAccount } from '../types';
import { formatCurrencyBRL, getParkedHours } from '../lib/formatters';
import {
  BackupManagementTab,
  OwnerAnalyticsSection,
  PricingConfigTab,
  RecordsManagementTab,
  Security2FATab,
} from './OwnerAdminModules';
import { AnimatedDeleteButton } from './AnimatedDeleteButton';
import { ReceiptModal } from './ReceiptModal';

// ─── Tipos ────────────────────────────────────────────────────────────────────
interface OnlineClient {
  phone: string;
  name: string;
  loginAt: string;
  bikesCount: number;
}

interface OwnerDashboardProps {
  authToken: string;
  adminName: string;
  onLogout: () => void;
}

// ─── Utilitários ─────────────────────────────────────────────────────────────
function ago(isoString: string): string {
  const diff = Date.now() - new Date(isoString).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'agora';
  if (mins < 60) return `${mins}min atrás`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h atrás`;
  return `${Math.floor(hrs / 24)}d atrás`;
}

function formatBRL(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
}

// ─── Mini calendário ──────────────────────────────────────────────────────────
function MiniCalendar({ bikes }: { bikes: BikeRecord[] }) {
  const [current, setCurrent] = useState(new Date());

  const year = current.getFullYear();
  const month = current.getMonth();
  const monthName = current.toLocaleString('pt-BR', { month: 'long', year: 'numeric' });

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  // Mapa de entradas por dia
  const entryMap = useMemo(() => {
    const m: Record<string, number> = {};
    bikes.forEach((b) => {
      const d = b.entryDate; // YYYY-MM-DD
      m[d] = (m[d] || 0) + 1;
    });
    return m;
  }, [bikes]);

  const today = new Date().toISOString().slice(0, 10);

  const cells: (number | null)[] = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <div className="bg-white rounded-2xl shadow p-5">
      <div className="flex items-center justify-between mb-4">
        <button
          onClick={() => setCurrent(new Date(year, month - 1, 1))}
          className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-600 transition-colors"
        >‹</button>
        <h3 className="font-bold text-slate-800 capitalize">{monthName}</h3>
        <button
          onClick={() => setCurrent(new Date(year, month + 1, 1))}
          className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-600 transition-colors"
        >›</button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-xs text-center mb-2">
        {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d, i) => (
          <div key={i} className="text-slate-400 font-semibold py-1">{d}</div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {cells.map((day, idx) => {
          if (!day) return <div key={idx} />;
          const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
          const count = entryMap[dateStr] || 0;
          const isToday = dateStr === today;

          return (
            <div
              key={idx}
              title={count > 0 ? `${count} entrada(s)` : undefined}
              className={`
                relative flex flex-col items-center justify-center rounded-lg py-1.5 text-xs font-medium cursor-default transition-all
                ${isToday ? 'bg-blue-600 text-white shadow-md' : count > 0 ? 'bg-green-50 text-green-700 hover:bg-green-100' : 'text-slate-600 hover:bg-slate-50'}
              `}
            >
              <span>{day}</span>
              {count > 0 && (
                <span className={`text-[10px] font-bold ${isToday ? 'text-blue-100' : 'text-green-500'}`}>
                  {count}
                </span>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex items-center gap-4 text-xs text-slate-500">
        <div className="flex items-center gap-1.5"><div className="w-3 h-3 rounded bg-blue-600" /> Hoje</div>
        <div className="flex items-center gap-1.5"><div className="w-3 h-3 rounded bg-green-100 border border-green-200" /> Com entradas</div>
      </div>
    </div>
  );
}

// ─── Card de Stat ─────────────────────────────────────────────────────────────
function StatCard({
  icon, label, value, sub, color,
}: { icon: string; label: string; value: string | number; sub?: string; color: string }) {
  return (
    <div className={`bg-gradient-to-br ${color} rounded-2xl p-5 text-white shadow-lg`}>
      <div className="text-3xl mb-2">{icon}</div>
      <div className="text-3xl font-black">{value}</div>
      <div className="text-sm opacity-80 mt-1">{label}</div>
      {sub && <div className="text-xs opacity-60 mt-0.5">{sub}</div>}
    </div>
  );
}

// ─── Painel de Clientes Online ────────────────────────────────────────────────
function OnlineClientsPanel({ onlineClients }: { onlineClients: OnlineClient[] }) {
  if (onlineClients.length === 0) {
    return (
      <div className="bg-white rounded-2xl shadow p-6 text-center text-slate-400">
        <div className="text-4xl mb-2">👤</div>
        <p className="text-sm">Nenhum cliente conectado agora</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl shadow divide-y divide-slate-100 overflow-hidden">
      {onlineClients.map((c, i) => (
        <div key={i} className="flex items-center gap-3 px-5 py-3">
          <div className="relative">
            <div className="w-9 h-9 rounded-full bg-green-100 flex items-center justify-center font-bold text-green-700 text-sm">
              {c.name.charAt(0).toUpperCase()}
            </div>
            <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-green-400 rounded-full border-2 border-white" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-semibold text-slate-800 text-sm truncate">{c.name}</div>
            <div className="text-slate-400 text-xs">{c.phone} · {ago(c.loginAt)}</div>
          </div>
          <div className="text-blue-600 font-bold text-sm">{c.bikesCount} bike{c.bikesCount !== 1 ? 's' : ''}</div>
        </div>
      ))}
    </div>
  );
}

// ─── Lista de bikes pendentes / vencendo ──────────────────────────────────────
function PendingBikesPanel({ bikes, alertHours }: { bikes: BikeRecord[]; alertHours: number }) {
  const now = Date.now();

  const rows = bikes
    .filter((b) => b.status === 'Guardada')
    .map((b) => {
      const hours = getParkedHours(b.entryIso);
      const overdue = b.paymentStatus === 'Pendente' && hours >= alertHours;
      const warning = b.paymentStatus === 'Pendente' && hours >= alertHours * 0.75 && !overdue;
      return { ...b, hours, overdue, warning };
    })
    .sort((a, b) => b.hours - a.hours);

  if (rows.length === 0) {
    return (
      <div className="bg-white rounded-2xl shadow p-6 text-center text-slate-400">
        <div className="text-4xl mb-2">✅</div>
        <p className="text-sm">Nenhuma bicicleta com pagamento pendente</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl shadow divide-y divide-slate-100 overflow-hidden max-h-80 overflow-y-auto">
      {rows.map((b) => (
        <div
          key={b.id}
          className={`flex items-center gap-3 px-5 py-3 ${b.overdue ? 'bg-red-50' : b.warning ? 'bg-amber-50' : ''}`}
        >
          <div className={`w-2 h-10 rounded-full flex-shrink-0 ${b.overdue ? 'bg-red-500' : b.warning ? 'bg-amber-400' : 'bg-green-400'}`} />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono font-bold text-blue-600 text-sm">{b.serialNumber}</span>
              {b.overdue && <span className="text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded-full font-bold">VENCIDO</span>}
              {b.warning && <span className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full font-bold">ATENÇÃO</span>}
            </div>
            <div className="text-slate-500 text-xs truncate">{b.clientName} · {b.clientPhone}</div>
          </div>
          <div className="text-right">
            <div className={`font-bold text-sm ${b.overdue ? 'text-red-600' : b.warning ? 'text-amber-600' : 'text-slate-700'}`}>
              {Math.floor(b.hours)}h{Math.round((b.hours % 1) * 60)}min
            </div>
            <div className="text-xs text-slate-400">{formatBRL(b.feeCharged)}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Painel de pagamentos recentes ────────────────────────────────────────────
function PaymentsPanel({ bikes }: { bikes: BikeRecord[] }) {
  const paid = bikes
    .filter((b) => b.paymentStatus === 'Pago' && b.status === 'Retirada' && b.exitIso)
    .sort((a, b) => new Date(b.exitIso!).getTime() - new Date(a.exitIso!).getTime())
    .slice(0, 10);

  const todayStr = new Date().toISOString().slice(0, 10);
  const todayRevenue = bikes
    .filter((b) => b.paymentStatus === 'Pago' && b.entryDate === todayStr)
    .reduce((sum, b) => sum + b.feeCharged, 0);

  const monthStr = new Date().toISOString().slice(0, 7);
  const monthRevenue = bikes
    .filter((b) => b.paymentStatus === 'Pago' && b.entryDate.startsWith(monthStr))
    .reduce((sum, b) => sum + b.feeCharged, 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-green-50 border border-green-100 rounded-2xl p-4">
          <div className="text-green-500 text-xs font-bold uppercase tracking-wide mb-1">💰 Hoje</div>
          <div className="text-green-700 font-black text-2xl">{formatBRL(todayRevenue)}</div>
        </div>
        <div className="bg-blue-50 border border-blue-100 rounded-2xl p-4">
          <div className="text-blue-500 text-xs font-bold uppercase tracking-wide mb-1">📅 Este mês</div>
          <div className="text-blue-700 font-black text-2xl">{formatBRL(monthRevenue)}</div>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow divide-y divide-slate-100 overflow-hidden">
        <div className="px-5 py-3 bg-slate-50 flex items-center justify-between">
          <span className="font-bold text-slate-700 text-sm">Pagamentos Recentes</span>
          <span className="text-xs text-slate-400">{paid.length} registros</span>
        </div>
        {paid.length === 0 ? (
          <div className="p-6 text-center text-slate-400 text-sm">Nenhum pagamento registrado</div>
        ) : (
          paid.map((b) => (
            <div key={b.id} className="flex items-center gap-3 px-5 py-3">
              <div className="w-8 h-8 rounded-full bg-green-100 flex items-center justify-center text-green-600 font-bold text-xs">
                {formatBRL(b.feeCharged).replace('R$\u00a0', 'R$')}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold text-slate-800 truncate">{b.clientName}</div>
                <div className="text-xs text-slate-400">{b.serialNumber} · {ago(b.exitIso!)}</div>
              </div>
              <div className="text-green-600 font-bold text-sm">{formatBRL(b.feeCharged)}</div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// ─── Logs de auditoria ────────────────────────────────────────────────────────
function AuditPanel({ token }: { token: string }) {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/admin/audit-logs', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    })
      .then((r) => (r.ok ? r.json() : []))
      .then((d: AuditLogEntry[] | { logs: AuditLogEntry[] }) => {
        if (Array.isArray(d)) setLogs(d);
        else setLogs(d?.logs ?? []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [token]);

  const getBadgeStyle = (action: string) => {
    if (
      action.includes('NEGAD') ||
      action.includes('FALHA') ||
      action.includes('BLOQUEIO') ||
      action.includes('NAO_AUTORIZADO') ||
      action.includes('ELEVACAO') ||
      action.includes('EXCLUSAO')
    ) {
      return 'bg-rose-100 text-rose-800 border border-rose-200';
    }
    if (action.includes('2FA') || action.includes('REVOGACAO')) {
      return 'bg-purple-100 text-purple-800 border border-purple-200';
    }
    if (action.includes('ENTRADA')) return 'bg-green-100 text-green-700';
    if (action.includes('SAIDA')) return 'bg-blue-100 text-blue-700';
    if (action.includes('EDICAO')) return 'bg-amber-100 text-amber-800';
    return 'bg-slate-100 text-slate-700';
  };

  if (loading) return <div className="text-center py-10 text-slate-400">Carregando logs...</div>;

  return (
    <div className="bg-white rounded-2xl shadow divide-y divide-slate-100 overflow-hidden max-h-[540px] overflow-y-auto">
      {logs.slice(0, 120).map((log) => (
        <div key={log.id} className="flex items-start gap-3 px-5 py-3 hover:bg-slate-50/70">
          <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full whitespace-nowrap ${getBadgeStyle(log.action)}`}>
            {log.action.replace(/_/g, ' ')}
          </span>
          <div className="flex-1 min-w-0">
            <div className="text-xs text-slate-700 break-words">{log.details}</div>
            <div className="text-xs text-slate-400 mt-0.5">
              {log.username} · {new Date(log.timestamp).toLocaleString('pt-BR')} ({ago(log.timestamp)})
            </div>
          </div>
        </div>
      ))}
      {logs.length === 0 && (
        <div className="p-6 text-center text-slate-400 text-sm">Nenhum log registrado</div>
      )}
    </div>
  );
}

// ─── Gerenciamento de Acessos (Operadores e Administradores) ─────────────────
interface AccessManagementPanelProps {
  token: string;
  users: UserAccount[];
  onRefreshUsers: () => Promise<void>;
}

// Agrupa usuários por nome do bicicletário
interface StationGroup {
  stationName: string;
  operador: UserAccount | null;
  admin: UserAccount | null;
}

function groupByStation(users: UserAccount[]): StationGroup[] {
  const map = new Map<string, StationGroup>();

  for (const u of users) {
    const name = (u.stationName || '').trim() || u.fullName;
    if (!map.has(name)) {
      map.set(name, { stationName: name, operador: null, admin: null });
    }
    const g = map.get(name)!;
    if (u.role === 'operador') g.operador = u;
    else g.admin = u;
  }

  // Usuários sem bicicletário definido que ficaram sem grupo ficam individualmente
  return Array.from(map.values());
}

function AccessManagementPanel({ token, users, onRefreshUsers }: AccessManagementPanelProps) {
  // ── Formulário: dados do bicicletário ─────────────────────────────────────
  const [stationName, setStationName] = useState('');
  const [address, setAddress]         = useState('');

  // ── Credenciais do Operador ────────────────────────────────────────────────
  const [opFullName, setOpFullName]   = useState('');
  const [opUsername, setOpUsername]   = useState('');
  const [opPassword, setOpPassword]   = useState('');
  const [showOpPass, setShowOpPass]   = useState(false);

  // ── Credenciais do Admin ───────────────────────────────────────────────────
  const [adFullName, setAdFullName]       = useState('');
  const [adUsername, setAdUsername]       = useState('');
  const [adPassword, setAdPassword]       = useState('');
  const [adGoogleEmail, setAdGoogleEmail] = useState('');
  const [showAdPass, setShowAdPass]       = useState(false);

  const [submitting, setSubmitting]   = useState(false);
  const [msg, setMsg]                 = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // ── Lista: qual cartão de bicicletário está expandido ─────────────────────
  const [expandedStation, setExpandedStation] = useState<string | null>(null);

  const headers = useMemo(() => {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) h.Authorization = `Bearer ${token}`;
    return h;
  }, [token]);

  // Cria um usuário no servidor
  const createOne = async (payload: {
    fullName: string;
    username: string;
    password: string;
    role: 'operador' | 'admin';
    stationName: string;
    address: string;
    googleEmail?: string;
  }) => {
    const res = await fetch('/api/admin/users', {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) throw new Error(data.error || 'Erro ao criar acesso.');
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);

    if (!stationName.trim()) {
      setMsg({ type: 'err', text: 'Informe o nome do bicicletário.' });
      return;
    }

    const hasOp = opUsername.trim() && opPassword && opFullName.trim();
    const hasAd = adUsername.trim() && adPassword && adFullName.trim();

    if (!hasOp && !hasAd) {
      setMsg({ type: 'err', text: 'Preencha pelo menos um acesso (Operador ou Painel Administrativo).' });
      return;
    }

    if (hasOp && opPassword.length < 6) {
      setMsg({ type: 'err', text: 'A senha do Operador deve ter pelo menos 6 caracteres.' });
      return;
    }
    if (hasAd && adPassword.length < 6) {
      setMsg({ type: 'err', text: 'A senha do Painel Administrativo deve ter pelo menos 6 caracteres.' });
      return;
    }

    setSubmitting(true);
    try {
      if (hasOp) {
        await createOne({
          fullName: opFullName.trim(),
          username: opUsername.trim().toLowerCase(),
          password: opPassword,
          role: 'operador',
          stationName: stationName.trim(),
          address: address.trim(),
        });
      }
      if (hasAd) {
        await createOne({
          fullName: adFullName.trim(),
          username: adUsername.trim().toLowerCase(),
          password: adPassword,
          role: 'admin',
          stationName: stationName.trim(),
          address: address.trim(),
          googleEmail: adGoogleEmail.trim().toLowerCase(),
        });
      }

      setMsg({ type: 'ok', text: `Acessos do bicicletário "${stationName.trim()}" cadastrados com sucesso!` });
      setStationName(''); setAddress('');
      setOpFullName(''); setOpUsername(''); setOpPassword('');
      setAdFullName(''); setAdUsername(''); setAdPassword(''); setAdGoogleEmail('');
      await onRefreshUsers();
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Falha ao cadastrar.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (u: UserAccount) => {
    try {
      await fetch(`/api/admin/users/${u.id}`, {
        method: 'PUT',
        headers,
        credentials: 'include',
        body: JSON.stringify({ active: !u.active }),
      });
      await onRefreshUsers();
    } catch { /* silencia */ }
  };

  const handleDelete = async (u: UserAccount): Promise<boolean> => {
    try {
      const res = await fetch(`/api/admin/users/${u.id}`, {
        method: 'DELETE',
        headers,
        credentials: 'include',
      });
      if (res.ok) {
        return true;
      }
      setMsg({ type: 'err', text: `Não foi possível excluir @${u.username}.` });
      return false;
    } catch {
      setMsg({ type: 'err', text: 'Erro de conexão ao excluir usuário.' });
      return false;
    }
  };

  const stations = groupByStation(users);

  return (
    <div className="space-y-6">

      {/* ── Formulário de Cadastro por Bicicletário ─────────────────────────── */}
      <div className="bg-white rounded-2xl shadow-md border border-slate-100 p-6">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-xl bg-purple-100 flex items-center justify-center text-xl">🏢</div>
          <div>
            <h3 className="font-extrabold text-slate-800 text-lg">Cadastrar Novo Login e Senha</h3>
            <p className="text-slate-400 text-xs">
              Defina o bicicletário e configure os dois tipos de acesso em um único cadastro.
            </p>
          </div>
        </div>

        {msg && (
          <div className={`mb-4 px-4 py-3 rounded-xl text-sm font-semibold flex items-center justify-between ${
            msg.type === 'ok' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-rose-50 text-rose-800 border border-rose-200'
          }`}>
            <span>{msg.type === 'ok' ? '✅' : '⚠️'} {msg.text}</span>
            <button onClick={() => setMsg(null)} className="text-xs opacity-60 hover:opacity-100 ml-2">✕</button>
          </div>
        )}

        <form onSubmit={handleCreate} className="space-y-5">

          {/* Dados do Bicicletário */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5 mb-1">
              🏢 Dados do Bicicletário
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1.5">Nome do Bicicletário *</label>
                <input
                  type="text"
                  required
                  value={stationName}
                  onChange={(e) => setStationName(e.target.value)}
                  placeholder="Ex: Bicicletário Centro, Terminal Leste"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1.5">Endereço</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Ex: Rua das Flores, 123 – Centro"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all"
                />
              </div>
            </div>
          </div>

          {/* Bloco Operador */}
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-3">
            <div className="text-xs font-black text-emerald-700 uppercase tracking-wider flex items-center gap-1.5">
              🖥️ Acesso do Operador (Sistema) — Entrada e Saída de Bicicletas
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1.5">Nome Completo</label>
                <input
                  type="text"
                  value={opFullName}
                  onChange={(e) => setOpFullName(e.target.value)}
                  placeholder="Ex: João Porteiro"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1.5">Login do Operador</label>
                <input
                  type="text"
                  value={opUsername}
                  onChange={(e) => setOpUsername(e.target.value)}
                  placeholder="Ex: operador1, portaria"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1.5">Senha do Operador</label>
                <div className="relative">
                  <input
                    type={showOpPass ? 'text' : 'password'}
                    minLength={6}
                    value={opPassword}
                    onChange={(e) => setOpPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 pr-10 bg-white border border-slate-300 rounded-xl text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                  />
                  <button type="button" onClick={() => setShowOpPass(!showOpPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-sm">
                    {showOpPass ? '🙈' : '👁️'}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Bloco Painel Administrativo */}
          <div className="p-4 rounded-xl bg-purple-50 border border-purple-200 space-y-3">
            <div className="text-xs font-black text-purple-700 uppercase tracking-wider flex items-center gap-1.5">
              🛡️ Painel Administrativo — Gestão Completa do Sistema
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1.5">Nome Completo</label>
                <input
                  type="text"
                  value={adFullName}
                  onChange={(e) => setAdFullName(e.target.value)}
                  placeholder="Ex: Maria Gestora"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1.5">Login do Painel Admin</label>
                <input
                  type="text"
                  value={adUsername}
                  onChange={(e) => setAdUsername(e.target.value)}
                  placeholder="Ex: admin_centro"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1.5">Senha do Painel Admin</label>
                <div className="relative">
                  <input
                    type={showAdPass ? 'text' : 'password'}
                    minLength={6}
                    value={adPassword}
                    onChange={(e) => setAdPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 pr-10 bg-white border border-slate-300 rounded-xl text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all"
                  />
                  <button type="button" onClick={() => setShowAdPass(!showAdPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-sm">
                    {showAdPass ? '🙈' : '👁️'}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1.5">Conta Google (2ª Etapa)</label>
                <input
                  type="email"
                  value={adGoogleEmail}
                  onChange={(e) => setAdGoogleEmail(e.target.value)}
                  placeholder="exemplo@gmail.com"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-purple-700 to-indigo-700 hover:from-purple-600 hover:to-indigo-600 text-white font-bold text-sm shadow-md transition-all hover:scale-[1.01] active:scale-100 disabled:opacity-50 cursor-pointer flex items-center gap-2"
            >
              {submitting ? (
                <>
                  <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                  </svg>
                  Salvando...
                </>
              ) : (
                <><span>➕</span> Cadastrar Novo Acesso</>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* ── Acessos Cadastrados — Agrupados por Bicicletário ──────────────────── */}
      <div className="bg-white rounded-2xl shadow-md border border-slate-100 overflow-hidden">
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
          <div className="font-bold text-slate-800 text-sm flex items-center gap-2">
            🏢 Acessos Cadastrados no Sistema ({stations.length} bicicletário{stations.length !== 1 ? 's' : ''})
          </div>
          <button
            onClick={() => void onRefreshUsers()}
            className="text-xs text-purple-700 hover:text-purple-900 font-semibold flex items-center gap-1 cursor-pointer"
          >
            🔄 Atualizar Lista
          </button>
        </div>

        {stations.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-sm">
            Nenhum acesso cadastrado além do administrador principal.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {stations.map((s) => {
              const key = s.stationName;
              const isOpen = expandedStation === key;
              return (
                <div key={key}>
                  {/* Cabeçalho do card do bicicletário — clicável */}
                  <button
                    type="button"
                    onClick={() => setExpandedStation(isOpen ? null : key)}
                    className="w-full text-left px-6 py-4 flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center text-white text-lg shadow-xs">
                        🚲
                      </div>
                      <div>
                        <div className="font-extrabold text-slate-800 text-base">{s.stationName}</div>
                        <div className="flex items-center gap-2 mt-0.5">
                          {s.operador && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                              🖥️ Operador
                            </span>
                          )}
                          {s.admin && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 border border-purple-200">
                              🛡️ Admin
                            </span>
                          )}
                          {/* Endereço se disponível */}
                          {(s.operador?.address || s.admin?.address) && (
                            <span className="text-[11px] text-slate-400 truncate max-w-xs">
                              📍 {s.operador?.address || s.admin?.address}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <span className={`text-slate-400 text-lg transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}>
                      ▾
                    </span>
                  </button>

                  {/* Detalhe expandido */}
                  {isOpen && (
                    <div className="px-6 pb-5 space-y-3 bg-slate-50/50 border-t border-slate-100">

                      {/* Endereço completo */}
                      {(s.operador?.address || s.admin?.address) && (
                        <div className="pt-3 text-sm text-slate-600 flex items-center gap-2">
                          <span className="text-base">📍</span>
                          <span>{s.operador?.address || s.admin?.address}</span>
                        </div>
                      )}

                      {/* Bloco: Acesso do Operador */}
                      {s.operador ? (
                        <div className="mt-3 p-4 rounded-xl bg-emerald-50 border border-emerald-200">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <div>
                              <div className="text-xs font-black text-emerald-700 uppercase tracking-wider mb-1.5">
                                🖥️ Acesso do Operador (Sistema)
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-800">{s.operador.fullName}</span>
                                <span className="text-xs font-mono text-slate-500 bg-white px-2 py-0.5 rounded-md border border-slate-200">
                                  @{s.operador.username}
                                </span>
                                {s.operador.active ? (
                                  <span className="text-[11px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">● Ativo</span>
                                ) : (
                                  <span className="text-[11px] font-bold bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full">Inativo</span>
                                )}
                              </div>
                              <div className="text-xs text-slate-400 mt-1">
                                Cadastrado em {new Date(s.operador.createdAt).toLocaleDateString('pt-BR')}
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleToggleActive(s.operador!)}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                                  s.operador.active
                                    ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                                    : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                }`}
                              >
                                {s.operador.active ? 'Pausar' : 'Ativar'}
                              </button>
                              <AnimatedDeleteButton
                                label="Excluir"
                                size="sm"
                                tone="soft"
                                onConfirm={() => handleDelete(s.operador!)}
                                onSuccessAfterAnimation={async () => {
                                  setMsg({ type: 'ok', text: `Acesso de @${s.operador!.username} removido.` });
                                  await onRefreshUsers();
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-3 p-3 rounded-xl bg-slate-100 border border-dashed border-slate-300 text-xs text-slate-400 text-center">
                          Nenhum Acesso do Operador cadastrado para este bicicletário
                        </div>
                      )}

                      {/* Bloco: Painel Administrativo */}
                      {s.admin ? (
                        <div className="p-4 rounded-xl bg-purple-50 border border-purple-200">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <div>
                              <div className="text-xs font-black text-purple-700 uppercase tracking-wider mb-1.5">
                                🛡️ Painel Administrativo
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-800">{s.admin.fullName}</span>
                                <span className="text-xs font-mono text-slate-500 bg-white px-2 py-0.5 rounded-md border border-slate-200">
                                  @{s.admin.username}
                                </span>
                                {s.admin.active ? (
                                  <span className="text-[11px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">● Ativo</span>
                                ) : (
                                  <span className="text-[11px] font-bold bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full">Inativo</span>
                                )}
                              </div>
                              <div className="text-xs text-slate-400 mt-1">
                                Cadastrado em {new Date(s.admin.createdAt).toLocaleDateString('pt-BR')}
                              </div>
                              {s.admin.googleEmail && (
                                <div className="text-xs text-purple-700 font-semibold mt-1 flex items-center gap-1.5">
                                  <span>📧 Conta Google:</span>
                                  <span className="font-mono bg-purple-100/70 text-purple-900 px-2 py-0.5 rounded-md border border-purple-200">
                                    {s.admin.googleEmail}
                                  </span>
                                </div>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleToggleActive(s.admin!)}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                                  s.admin.active
                                    ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                                    : 'bg-purple-100 text-purple-800 hover:bg-purple-200'
                                }`}
                              >
                                {s.admin.active ? 'Pausar' : 'Ativar'}
                              </button>
                              <AnimatedDeleteButton
                                label="Excluir"
                                size="sm"
                                tone="soft"
                                onConfirm={() => handleDelete(s.admin!)}
                                onSuccessAfterAnimation={async () => {
                                  setMsg({ type: 'ok', text: `Acesso de @${s.admin!.username} removido.` });
                                  await onRefreshUsers();
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="p-3 rounded-xl bg-slate-100 border border-dashed border-slate-300 text-xs text-slate-400 text-center">
                          Nenhum Painel Administrativo cadastrado para este bicicletário
                        </div>
                      )}

                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Componente principal ─────────────────────────────────────────────────────
export function OwnerDashboard({ authToken, adminName, onLogout }: OwnerDashboardProps) {
  const [tab, setTab] = useState<
    'overview' | 'records' | 'clients' | 'payments' | 'pricing' | 'calendar' | 'audit' | 'security'
  >('overview');
  const [clientsSubTab, setClientsSubTab] = useState<'accesses' | 'bikes'>('accesses');
  const [bikes, setBikes] = useState<BikeRecord[]>([]);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [settings, setSettings] = useState<PricingSettings | null>(null);
  const [onlineClients, setOnlineClients] = useState<OnlineClient[]>([]);
  const [receiptBike, setReceiptBike] = useState<BikeRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdate, setLastUpdate] = useState(new Date());

  const headers = useMemo<Record<string, string>>(
    () => (authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    [authToken],
  );

  const refreshUsers = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/users', { headers, credentials: 'include' });
      if (res.status === 401 || res.status === 403) {
        onLogout();
        return;
      }
      if (res.ok) setUsers((await res.json()) as UserAccount[]);
    } catch {
      // silencia
    }
  }, [headers, onLogout]);

  const refresh = useCallback(async () => {
    try {
      const [bikesRes, statsRes, settingsRes, onlineRes, usersRes] = await Promise.all([
        fetch('/api/bikes', { headers, credentials: 'include' }),
        fetch('/api/admin/stats', { headers, credentials: 'include' }),
        fetch('/api/settings', { headers, credentials: 'include' }),
        fetch('/api/owner/online-clients', { headers, credentials: 'include' }),
        fetch('/api/admin/users', { headers, credentials: 'include' }),
      ]);
      if (statsRes.status === 401 || statsRes.status === 403) {
        onLogout();
        return;
      }
      if (bikesRes.ok) setBikes(await bikesRes.json());
      if (statsRes.ok) setStats(await statsRes.json());
      if (settingsRes.ok) setSettings(await settingsRes.json());
      if (onlineRes.ok) setOnlineClients((await onlineRes.json()) as OnlineClient[]);
      if (usersRes.ok) setUsers((await usersRes.json()) as UserAccount[]);
      setLastUpdate(new Date());
    } catch {
      // silencia
    } finally {
      setLoading(false);
    }
  }, [headers, onLogout]);

  useEffect(() => {
    void refresh();
    const id = setInterval(() => void refresh(), 30000);
    return () => clearInterval(id);
  }, [refresh]);

  const guardadas = bikes.filter((b) => b.status === 'Guardada');
  const pendentes = guardadas.filter((b) => b.paymentStatus === 'Pendente');

  const tabs = [
    { id: 'overview', icon: '📊', label: 'Visão Geral' },
    { id: 'records', icon: '📝', label: 'Registros' },
    { id: 'clients', icon: '👥', label: 'Clientes e Acessos' },
    { id: 'payments', icon: '💰', label: 'Pagamentos' },
    { id: 'pricing', icon: '⚙️', label: 'Configurações' },
    { id: 'calendar', icon: '📅', label: 'Calendário' },
    { id: 'audit', icon: '📋', label: 'Auditoria e Backup' },
    { id: 'security', icon: '🔐', label: 'Segurança 2FA' },
  ] as const;

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-gradient-to-r from-purple-950 via-purple-900 to-indigo-900 text-white px-4 py-4 shadow-xl">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-yellow-400 flex items-center justify-center text-xl shadow">👑</div>
            <div>
              <div className="font-black text-lg leading-none flex items-center gap-2">
                <span>Painel do Dono</span>
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                  2FA Protegido
                </span>
              </div>
              <div className="text-purple-200 text-xs mt-0.5">Olá, {adminName}!</div>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs text-purple-200">
            <span className="hidden md:inline">Atualizado {lastUpdate.toLocaleTimeString('pt-BR')}</span>
            <button
              onClick={() => void refresh()}
              className="bg-purple-800 hover:bg-purple-700 rounded-lg p-2 transition-colors cursor-pointer"
              title="Atualizar dados"
            >
              🔄
            </button>
            <button
              onClick={onLogout}
              className="bg-red-600/90 hover:bg-red-600 rounded-lg px-3.5 py-2 transition-colors font-bold text-white cursor-pointer"
              title="Encerrar e invalidar sessão do proprietário"
            >
              Sair
            </button>
          </div>
        </div>
      </header>

      {/* Tabs */}
      <div className="bg-white border-b border-slate-200 px-4">
        <div className="max-w-6xl mx-auto flex overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-2 px-5 py-4 text-sm font-semibold whitespace-nowrap border-b-2 transition-colors ${
                tab === t.id
                  ? 'border-purple-600 text-purple-700'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              <span>{t.icon}</span>
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Conteúdo */}
      <main className="max-w-6xl mx-auto px-4 py-6">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-400">
            <svg className="animate-spin w-12 h-12 mb-4" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
            </svg>
            <p>Carregando dados...</p>
          </div>
        ) : (
          <>
            {/* ── VISÃO GERAL ─────────────────────────────────────────────── */}
            {tab === 'overview' && (
              <div className="space-y-6">
                {/* Stats */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <StatCard icon="🔒" label="Guardadas" value={guardadas.length} sub={`de ${settings?.maxCapacity ?? 100}`} color="from-green-500 to-green-600" />
                  <StatCard icon="⏳" label="Pendentes" value={pendentes.length} sub="aguardando pagamento" color="from-amber-500 to-amber-600" />
                  <StatCard icon="💰" label="Faturamento Hoje" value={formatBRL(stats?.dailyRevenue ?? 0)} color="from-blue-500 to-blue-600" />
                  <StatCard icon="🌐" label="Online Agora" value={onlineClients.length} sub="clientes consultando" color="from-purple-500 to-purple-600" />
                </div>

                {/* Grid de painéis */}
                <div className="grid md:grid-cols-2 gap-6">
                  {/* Clientes online */}
                  <div>
                    <h2 className="font-bold text-slate-700 mb-3 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
                      Clientes Conectados ({onlineClients.length})
                    </h2>
                    <OnlineClientsPanel onlineClients={onlineClients} />
                  </div>

                  {/* Alertas de pendências */}
                  <div>
                    <h2 className="font-bold text-slate-700 mb-3">⚠️ Pendências / Vencidos</h2>
                    <PendingBikesPanel bikes={bikes} alertHours={settings?.pendingAlertHours ?? 12} />
                  </div>
                </div>

                {/* Faturamento mensal */}
                <div className="grid md:grid-cols-3 gap-4">
                  <div className="bg-white rounded-2xl shadow p-5 text-center">
                    <div className="text-slate-400 text-xs uppercase tracking-wide mb-1">Hoje</div>
                    <div className="text-green-600 font-black text-3xl">{formatBRL(stats?.dailyRevenue ?? 0)}</div>
                  </div>
                  <div className="bg-white rounded-2xl shadow p-5 text-center">
                    <div className="text-slate-400 text-xs uppercase tracking-wide mb-1">Este Mês</div>
                    <div className="text-blue-600 font-black text-3xl">{formatBRL(stats?.monthlyRevenue ?? 0)}</div>
                  </div>
                  <div className="bg-white rounded-2xl shadow p-5 text-center">
                    <div className="text-slate-400 text-xs uppercase tracking-wide mb-1">Total Geral</div>
                    <div className="text-purple-600 font-black text-3xl">{formatBRL(stats?.annualRevenue ?? 0)}</div>
                  </div>
                </div>

                {/* Gráficos e Exportação PDF/CSV */}
                <OwnerAnalyticsSection stats={stats} bikes={bikes} />
              </div>
            )}

            {/* ── REGISTROS (EDIÇÃO, EXCLUSÃO, COMPROVANTE) ────────────────── */}
            {tab === 'records' && (
              <RecordsManagementTab
                token={authToken}
                bikes={bikes}
                onRefresh={refresh}
                onOpenReceipt={setReceiptBike}
              />
            )}

            {/* ── CLIENTES E ACESSOS ───────────────────────────────────────── */}
            {tab === 'clients' && (
              <div className="space-y-6">
                {/* Seletor de Sub-Abas */}
                <div className="flex flex-wrap gap-3 p-1.5 bg-slate-200/80 rounded-2xl w-fit">
                  <button
                    type="button"
                    onClick={() => setClientsSubTab('accesses')}
                    className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                      clientsSubTab === 'accesses'
                        ? 'bg-white text-purple-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <span>🔑</span>
                    <span>Criar e Gerenciar Acessos</span>
                    <span className="ml-1 px-2 py-0.5 rounded-full text-xs bg-purple-100 text-purple-800 font-extrabold">
                      {users.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setClientsSubTab('bikes')}
                    className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                      clientsSubTab === 'bikes'
                        ? 'bg-white text-purple-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <span>🚲</span>
                    <span>Bicicletas dos Clientes</span>
                    <span className="ml-1 px-2 py-0.5 rounded-full text-xs bg-emerald-100 text-emerald-800 font-extrabold">
                      {guardadas.length}
                    </span>
                  </button>
                </div>

                {/* Sub-Aba 1: Gerenciar Acessos (Operador e Admin) */}
                {clientsSubTab === 'accesses' && (
                  <AccessManagementPanel
                    token={authToken}
                    users={users}
                    onRefreshUsers={refreshUsers}
                  />
                )}

                {/* Sub-Aba 2: Bicicletas Guardadas */}
                {clientsSubTab === 'bikes' && (
                  <div className="space-y-4">
                    <h2 className="font-bold text-slate-700 text-lg flex items-center gap-2">
                      <span>🚲</span> Bicicletas Atualmente Guardadas ({guardadas.length})
                    </h2>
                    <div className="grid gap-4">
                      {guardadas.length === 0 ? (
                        <div className="bg-white rounded-2xl shadow p-10 text-center text-slate-400">
                          <div className="text-5xl mb-3">🚲</div>
                          <p>Nenhuma bicicleta guardada no momento</p>
                        </div>
                      ) : (
                        guardadas.map((b) => {
                          const hours = getParkedHours(b.entryIso);
                          const isLate =
                            b.paymentStatus === 'Pendente' &&
                            hours >= (settings?.pendingAlertHours ?? 12);
                          return (
                            <div
                              key={b.id}
                              className={`bg-white rounded-2xl shadow p-5 border-l-4 ${
                                isLate
                                  ? 'border-red-400'
                                  : b.paymentStatus === 'Pendente'
                                    ? 'border-amber-400'
                                    : 'border-green-400'
                              }`}
                            >
                              <div className="flex flex-wrap items-start gap-3 justify-between">
                                <div>
                                  <div className="flex items-center gap-2 mb-1">
                                    <span className="font-mono font-bold text-blue-600">
                                      {b.serialNumber}
                                    </span>
                                    {isLate && (
                                      <span className="text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded-full font-bold">
                                        VENCIDO
                                      </span>
                                    )}
                                    {!isLate && b.paymentStatus === 'Pendente' && (
                                      <span className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">
                                        Pendente
                                      </span>
                                    )}
                                    {b.paymentStatus === 'Pago' && (
                                      <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">
                                        Pago
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-slate-700 font-semibold">{b.clientName}</div>
                                  <div className="text-slate-400 text-sm">{b.clientPhone}</div>
                                </div>
                                <div className="text-right">
                                  <div className="text-slate-500 text-sm">
                                    {Math.floor(hours)}h {Math.round((hours % 1) * 60)}min guardada
                                  </div>
                                  <div className="text-slate-700 font-bold">
                                    {formatBRL(b.feeCharged)}
                                  </div>
                                  <div className="text-slate-400 text-xs">
                                    desde {new Date(b.entryIso).toLocaleString('pt-BR')}
                                  </div>
                                </div>
                              </div>
                              {b.bikeModel !== 'Não informado' && (
                                <div className="mt-3 flex gap-2 text-xs text-slate-500">
                                  <span>🚲 {b.bikeModel}</span>
                                  <span>· 🎨 {b.bikeColor}</span>
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ── PAGAMENTOS ─────────────────────────────────────────────── */}
            {tab === 'payments' && <PaymentsPanel bikes={bikes} />}

            {/* ── CONFIGURAÇÕES (TARIFAS E CAPACIDADE) ─────────────────────── */}
            {tab === 'pricing' && (
              <PricingConfigTab token={authToken} settings={settings} onRefresh={refresh} />
            )}

            {/* ── CALENDÁRIO ─────────────────────────────────────────────── */}
            {tab === 'calendar' && (
              <div className="grid md:grid-cols-2 gap-6">
                <MiniCalendar bikes={bikes} />
                <div>
                  <h3 className="font-bold text-slate-700 mb-3">📋 Registros de Hoje</h3>
                  <div className="space-y-3">
                    {bikes
                      .filter((b) => b.entryDate === new Date().toISOString().slice(0, 10))
                      .sort((a, b2) => new Date(b2.entryIso).getTime() - new Date(a.entryIso).getTime())
                      .map((b) => (
                        <div key={b.id} className="bg-white rounded-xl shadow p-4 flex items-center gap-3">
                          <div className={`w-2 h-10 rounded-full ${b.paymentStatus === 'Pago' ? 'bg-green-400' : 'bg-amber-400'}`} />
                          <div className="flex-1">
                            <div className="font-mono font-bold text-blue-600 text-sm">{b.serialNumber}</div>
                            <div className="text-slate-600 text-sm">{b.clientName}</div>
                          </div>
                          <div className="text-right">
                            <div className={`text-xs font-bold ${b.paymentStatus === 'Pago' ? 'text-green-600' : 'text-amber-600'}`}>
                              {b.paymentStatus}
                            </div>
                            <div className="text-xs text-slate-400">{b.entryTime}</div>
                          </div>
                        </div>
                      ))}
                    {bikes.filter((b) => b.entryDate === new Date().toISOString().slice(0, 10)).length === 0 && (
                      <div className="text-center py-10 text-slate-400 bg-white rounded-2xl shadow">
                        Nenhum registro hoje
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* ── AUDITORIA E BACKUP ──────────────────────────────────────── */}
            {tab === 'audit' && (
              <div className="space-y-6">
                <BackupManagementTab token={authToken} onRefresh={refresh} />
                <div>
                  <h2 className="font-bold text-slate-700 text-lg mb-4">📋 Log Completo de Auditoria e Segurança</h2>
                  <AuditPanel token={authToken} />
                </div>
              </div>
            )}

            {/* ── SEGURANÇA 2FA E SESSÕES ─────────────────────────────────── */}
            {tab === 'security' && <Security2FATab token={authToken} />}
          </>
        )}
      </main>

      <ReceiptModal bike={receiptBike} onClose={() => setReceiptBike(null)} />
    </div>
  );
}
