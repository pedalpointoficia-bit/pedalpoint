import React, { useEffect, useMemo, useState } from 'react';
import { Bike, Calendar as CalendarIcon, CreditCard, Filter, Search, Shield } from 'lucide-react';
import type { AuditLogEntry, BikeRecord, ManagerPaymentRecord } from '../types';
import { formatCurrencyBRL, formatDateBR, getTodayYMD } from '../lib/formatters';
import { BackupManagementTab } from './OwnerAdminModules';

export function OwnerCalendarTab({
  bikes,
  payments,
}: {
  bikes: BikeRecord[];
  payments: ManagerPaymentRecord[];
}) {
  const today = getTodayYMD();
  const [currentMonthDate, setCurrentMonthDate] = useState(new Date());
  const [selectedDay, setSelectedDay] = useState<string>(today);

  const year = currentMonthDate.getFullYear();
  const month = currentMonthDate.getMonth();
  const monthName = currentMonthDate.toLocaleString('pt-BR', { month: 'long', year: 'numeric' });
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const dayStats = useMemo(() => {
    const map: Record<string, { bikes: number; payments: number }> = {};
    for (const b of bikes) {
      map[b.entryDate] = map[b.entryDate] || { bikes: 0, payments: 0 };
      map[b.entryDate].bikes += 1;
    }
    for (const p of payments) {
      map[p.paidDate] = map[p.paidDate] || { bikes: 0, payments: 0 };
      map[p.paidDate].payments += 1;
    }
    return map;
  }, [bikes, payments]);

  const cells: (number | null)[] = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const dayBikes = useMemo(
    () =>
      bikes
        .filter((b) => b.entryDate === selectedDay)
        .sort((a, b) => new Date(b.entryIso).getTime() - new Date(a.entryIso).getTime()),
    [bikes, selectedDay],
  );

  const dayPayments = useMemo(
    () => payments.filter((p) => p.paidDate === selectedDay),
    [payments, selectedDay],
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Calendário clicável */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
        <div className="flex items-center justify-between mb-4">
          <button
            type="button"
            onClick={() => setCurrentMonthDate(new Date(year, month - 1, 1))}
            className="w-9 h-9 rounded-xl hover:bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 font-bold cursor-pointer"
          >
            ‹
          </button>
          <h3 className="font-extrabold text-slate-900 capitalize flex items-center gap-2">
            <CalendarIcon className="w-4 h-4 text-purple-700" />
            {monthName}
          </h3>
          <button
            type="button"
            onClick={() => setCurrentMonthDate(new Date(year, month + 1, 1))}
            className="w-9 h-9 rounded-xl hover:bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 font-bold cursor-pointer"
          >
            ›
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1.5 text-xs text-center mb-2">
          {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((d) => (
            <div key={d} className="text-slate-400 font-bold py-1 uppercase text-[10px]">
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {cells.map((day, idx) => {
            if (!day) return <div key={idx} />;
            const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const st = dayStats[dateStr];
            const isToday = dateStr === today;
            const isSelected = dateStr === selectedDay;

            return (
              <button
                key={idx}
                type="button"
                onClick={() => setSelectedDay(dateStr)}
                className={`relative flex flex-col items-center justify-center rounded-xl py-2 text-xs font-bold transition-all cursor-pointer border ${
                  isSelected
                    ? 'bg-purple-700 text-white border-purple-800 shadow-md scale-[1.03]'
                    : isToday
                      ? 'bg-blue-50 text-blue-800 border-blue-300'
                      : st
                        ? 'bg-emerald-50/70 text-slate-800 border-emerald-200 hover:bg-emerald-100/70'
                        : 'bg-white text-slate-600 border-slate-100 hover:bg-slate-50'
                }`}
              >
                <span>{day}</span>
                {st && (
                  <div className="flex items-center gap-1 mt-0.5">
                    {st.bikes > 0 && (
                      <span className={`text-[9px] px-1 rounded ${isSelected ? 'bg-white/20 text-white' : 'bg-emerald-200 text-emerald-900'}`}>
                        {st.bikes}b
                      </span>
                    )}
                    {st.payments > 0 && (
                      <span className={`text-[9px] px-1 rounded ${isSelected ? 'bg-amber-300 text-slate-900' : 'bg-purple-200 text-purple-900'}`}>
                        {st.payments}$
                      </span>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-4 text-[11px] text-slate-500">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-purple-700 inline-block" /> Dia selecionado
          </div>
          <div className="flex items-center gap-1.5">
            <span className="px-1.5 rounded bg-emerald-200 text-emerald-900 font-bold text-[10px]">b</span> Entradas de bicicletas
          </div>
          <div className="flex items-center gap-1.5">
            <span className="px-1.5 rounded bg-purple-200 text-purple-900 font-bold text-[10px]">$</span> Pagamentos de mensalidades
          </div>
        </div>
      </div>

      {/* Detalhes do Dia Selecionado */}
      <div className="space-y-4">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
            <div>
              <span className="text-[11px] font-bold text-purple-700 uppercase tracking-wider">Movimento do Dia</span>
              <h3 className="font-black text-slate-900 text-lg">{formatDateBR(selectedDay)}</h3>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                {dayBikes.length} bike(s)
              </span>
              <span className="px-2.5 py-1 rounded-full bg-purple-100 text-purple-800 font-bold">
                {dayPayments.length} pagto(s)
              </span>
            </div>
          </div>

          {/* Pagamentos de mensalidade no dia */}
          <div className="mb-5">
            <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-purple-700" />
              Pagamentos dos Gestores ({dayPayments.length})
            </h4>
            {dayPayments.length === 0 ? (
              <div className="p-3 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-400 text-center">
                Nenhum pagamento de mensalidade registrado nesta data.
              </div>
            ) : (
              <div className="space-y-2">
                {dayPayments.map((p) => (
                  <div key={p.id} className="p-3 rounded-xl bg-purple-50/70 border border-purple-200 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold text-slate-900">{p.stationName}</div>
                      <div className="text-slate-500">{p.managerName} · {p.paymentMethod} (Ref. {p.referenceMonth})</div>
                    </div>
                    <span className="font-mono font-black text-emerald-700">{formatCurrencyBRL(p.amount)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Registros de bicicletas no dia */}
          <div>
            <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Bike className="w-3.5 h-3.5 text-emerald-600" />
              Registros de Bicicletas ({dayBikes.length})
            </h4>
            {dayBikes.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-400 text-center">
                Nenhuma bicicleta cadastrada em {formatDateBR(selectedDay)}.
              </div>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {dayBikes.map((b) => (
                  <div key={b.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-blue-700">{b.serialNumber}</span>
                        {b.stationName && (
                          <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 text-[10px] font-bold">
                            {b.stationName}
                          </span>
                        )}
                      </div>
                      <div className="font-semibold text-slate-800 truncate">{b.clientName} · {b.bikeModel}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono font-bold text-slate-900">{formatCurrencyBRL(b.feeCharged)}</div>
                      <div className={`text-[11px] font-bold ${b.paymentStatus === 'Pago' ? 'text-emerald-600' : 'text-amber-600'}`}>
                        {b.status} · {b.paymentStatus}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function OwnerAuditAndBackupTab({
  token,
  onRefresh,
}: {
  token: string;
  onRefresh: () => Promise<void>;
}) {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState<'all' | 'login' | 'payment' | 'register' | 'delete'>('all');
  const [search, setSearch] = useState('');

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

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((log) => {
      const act = log.action.toUpperCase();
      if (typeFilter === 'login' && !act.includes('LOGIN') && !act.includes('LOGOUT') && !act.includes('2FA') && !act.includes('GOOGLE') && !act.includes('ETAPA1')) {
        return false;
      }
      if (typeFilter === 'payment' && !act.includes('PAGAMENTO') && !act.includes('LEMBRETE') && !act.includes('BLOQUEIO_GESTOR') && !act.includes('DESBLOQUEIO_GESTOR')) {
        return false;
      }
      if (typeFilter === 'register' && !act.includes('CADASTRO') && !act.includes('CRIACAO') && !act.includes('ENTRADA') && !act.includes('EDICAO') && !act.includes('ATUALIZACAO')) {
        return false;
      }
      if (typeFilter === 'delete' && !act.includes('EXCLUSAO')) {
        return false;
      }
      if (q) {
        return (
          log.action.toLowerCase().includes(q) ||
          log.username.toLowerCase().includes(q) ||
          log.details.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [logs, typeFilter, search]);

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
    if (action.includes('PAGAMENTO')) return 'bg-emerald-100 text-emerald-800 border border-emerald-200';
    if (action.includes('2FA') || action.includes('REVOGACAO') || action.includes('GOOGLE')) {
      return 'bg-purple-100 text-purple-800 border border-purple-200';
    }
    if (action.includes('ENTRADA') || action.includes('CADASTRO') || action.includes('CRIACAO')) return 'bg-green-100 text-green-800';
    if (action.includes('SAIDA')) return 'bg-blue-100 text-blue-800';
    if (action.includes('EDICAO') || action.includes('LEMBRETE')) return 'bg-amber-100 text-amber-800';
    return 'bg-slate-100 text-slate-700';
  };

  return (
    <div className="space-y-6">
      <BackupManagementTab token={token} onRefresh={onRefresh} />

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
              <Shield className="w-4 h-4 text-purple-700" />
              Log Completo de Auditoria e Segurança ({filteredLogs.length})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-slate-400 mr-1" />
              {[
                { id: 'all', label: 'Todos' },
                { id: 'login', label: 'Login / 2FA' },
                { id: 'payment', label: 'Pagamento / Cobrança' },
                { id: 'register', label: 'Cadastro / Edição' },
                { id: 'delete', label: 'Exclusão' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTypeFilter(opt.id as typeof typeFilter)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    typeFilter === opt.id
                      ? 'bg-purple-700 text-white shadow-xs'
                      : 'bg-white border border-slate-300 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filtrar usuário ou detalhe..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>
          </div>
        </div>

        {loading ? (
          <div className="text-center py-10 text-slate-400 text-sm">Carregando logs...</div>
        ) : (
          <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
            {filteredLogs.slice(0, 150).map((log) => (
              <div key={log.id} className="flex items-start gap-3 px-5 py-3 hover:bg-slate-50/80">
                <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full whitespace-nowrap ${getBadgeStyle(log.action)}`}>
                  {log.action.replace(/_/g, ' ')}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="text-xs text-slate-800 break-words font-medium">{log.details}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    @{log.username} · {new Date(log.timestamp).toLocaleString('pt-BR')}
                  </div>
                </div>
              </div>
            ))}
            {filteredLogs.length === 0 && (
              <div className="p-8 text-center text-slate-400 text-sm">
                Nenhum evento de auditoria encontrado para este filtro.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
