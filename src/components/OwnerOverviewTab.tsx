import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  BarChart3,
  Bell,
  Bike,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  FileSpreadsheet,
  History,
  Lock,
  Search,
  TrendingUp,
  Unlock,
  Users,
} from 'lucide-react';
import type { ManagerAccountRecord, OwnerSaasOverview } from '../types';
import { downloadCsvFile, getBillingRowTone, getBillingStatusBadgeClass } from '../lib/billing';
import { formatCurrencyBRL, formatDateBR } from '../lib/formatters';
import { downloadManagerPaymentsReportPdf } from '../lib/pdfExport';

interface OnlineClient {
  phone: string;
  name: string;
  loginAt: string;
  bikesCount: number;
}

interface OwnerOverviewTabProps {
  overview: OwnerSaasOverview | null;
  managers: ManagerAccountRecord[];
  onlineClients: OnlineClient[];
  onOpenPayModal: (managerId: string) => void;
  onOpenHistoryModal: (manager: ManagerAccountRecord) => void;
  onSendReminder: (manager: ManagerAccountRecord) => Promise<void>;
  onToggleBlock: (manager: ManagerAccountRecord) => Promise<void>;
}

function KpiCard({
  icon,
  label,
  value,
  sub,
  gradient,
  badge,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  sub?: string;
  gradient: string;
  badge?: string;
}) {
  return (
    <div className={`bg-gradient-to-br ${gradient} rounded-2xl p-4 sm:p-5 text-white shadow-md border border-white/15 flex flex-col justify-between`}>
      <div className="flex items-start justify-between gap-2">
        <div className="w-10 h-10 rounded-xl bg-white/15 backdrop-blur-xs flex items-center justify-center shrink-0">
          {icon}
        </div>
        {badge && (
          <span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-extrabold uppercase tracking-wider">
            {badge}
          </span>
        )}
      </div>
      <div className="mt-3">
        <div className="text-2xl sm:text-3xl font-black tabular-nums tracking-tight">{value}</div>
        <div className="text-xs sm:text-sm font-bold text-white/90 mt-0.5">{label}</div>
        {sub && <div className="text-[11px] text-white/75 mt-0.5">{sub}</div>}
      </div>
    </div>
  );
}

// Gráfico de linha SVG para Receita dos Últimos 30 Dias
function RevenueLineChart({ series }: { series: OwnerSaasOverview['revenueLast30Days'] }) {
  const maxVal = Math.max(100, ...series.map((d) => d.amount));
  const total30 = series.reduce((s, d) => s + d.amount, 0);
  const w = 600;
  const h = 160;
  const padX = 16;
  const padY = 18;
  const innerW = w - padX * 2;
  const innerH = h - padY * 2;

  const points = series.map((d, idx) => {
    const x = padX + (series.length <= 1 ? 0 : (idx / (series.length - 1)) * innerW);
    const y = padY + innerH - (d.amount / maxVal) * innerH;
    return { x, y, ...d };
  });

  const polyline = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaPath =
    points.length > 0
      ? `M ${points[0].x.toFixed(1)} ${(padY + innerH).toFixed(1)} L ${points.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' L ')} L ${points[points.length - 1].x.toFixed(1)} ${(padY + innerH).toFixed(1)} Z`
      : '';

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex flex-col justify-between">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h4 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-purple-700" />
            Receita dos Últimos 30 Dias (Mensalidades)
          </h4>
          <p className="text-xs text-slate-400">Pagamentos recebidos dos gestores</p>
        </div>
        <span className="text-sm font-black font-mono text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-xl">
          {formatCurrencyBRL(total30)}
        </span>
      </div>

      <div className="w-full overflow-hidden">
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-40 overflow-visible">
          <defs>
            <linearGradient id="revAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#7c3aed" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#7c3aed" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          {[0, 0.5, 1].map((t) => {
            const gy = padY + innerH * t;
            return <line key={t} x1={padX} y1={gy} x2={w - padX} y2={gy} stroke="#e2e8f0" strokeDasharray="3 3" />;
          })}
          {areaPath && <path d={areaPath} fill="url(#revAreaGrad)" />}
          {polyline && (
            <polyline
              fill="none"
              stroke="#6d28d9"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={polyline}
            />
          )}
          {points.map((p) => (
            <g key={p.date}>
              <circle
                cx={p.x}
                cy={p.y}
                r={p.amount > 0 ? 4 : 2}
                fill={p.amount > 0 ? '#10b981' : '#a78bfa'}
                stroke="#ffffff"
                strokeWidth="1.5"
              >
                <title>{`${formatDateBR(p.date)}: ${formatCurrencyBRL(p.amount)} (${p.count} pagto)`}</title>
              </circle>
            </g>
          ))}
        </svg>
        <div className="flex justify-between text-[10px] font-mono text-slate-400 px-1 mt-1">
          <span>{series[0] ? formatDateBR(series[0].date).slice(0, 5) : ''}</span>
          <span>{series[Math.floor(series.length / 2)] ? formatDateBR(series[Math.floor(series.length / 2)].date).slice(0, 5) : ''}</span>
          <span>{series[series.length - 1] ? formatDateBR(series[series.length - 1].date).slice(0, 5) : ''}</span>
        </div>
      </div>
    </div>
  );
}

export const OwnerOverviewTab: React.FC<OwnerOverviewTabProps> = ({
  overview,
  managers,
  onlineClients,
  onOpenPayModal,
  onOpenHistoryModal,
  onSendReminder,
  onToggleBlock,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('Todos');
  const [monthFilter, setMonthFilter] = useState<string>('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    managers.forEach((m) => {
      if (m.nextDueDate) set.add(m.nextDueDate.slice(0, 7));
      m.payments.forEach((p) => set.add(p.referenceMonth));
    });
    return Array.from(set).sort().reverse();
  }, [managers]);

  const filteredManagers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return managers.filter((m) => {
      if (statusFilter !== 'Todos' && m.status !== statusFilter) return false;
      if (monthFilter) {
        const matchDue = m.nextDueDate.startsWith(monthFilter);
        const matchPay = m.payments.some((p) => p.referenceMonth === monthFilter);
        if (!matchDue && !matchPay) return false;
      }
      if (q) {
        const hit =
          m.managerName.toLowerCase().includes(q) ||
          m.stationName.toLowerCase().includes(q) ||
          m.email.toLowerCase().includes(q) ||
          m.whatsapp.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [managers, search, statusFilter, monthFilter]);

  const attentionManagers = useMemo(
    () =>
      managers
        .filter(
          (m) =>
            m.status === 'Vencido' ||
            m.status === 'Bloqueado' ||
            m.status === 'Vencendo Hoje' ||
            m.status === 'Vencendo em 7 dias',
        )
        .sort((a, b) => a.daysUntilDue - b.daysUntilDue),
    [managers],
  );

  const handleExportCsv = () => {
    downloadCsvFile(
      `pedalpoint-pagamentos-gestores-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Gestor', 'Bicicletário', 'WhatsApp', 'E-mail', 'Plano', 'Mensalidade', 'Dia Venc.', 'Próx. Vencimento', 'Status', 'Último Pagamento'],
      filteredManagers.map((m) => [
        m.managerName,
        m.stationName,
        m.whatsapp,
        m.email,
        m.plan,
        m.monthlyFee.toFixed(2),
        m.dueDay,
        formatDateBR(m.nextDueDate),
        m.status,
        m.lastPaymentDate ? formatDateBR(m.lastPaymentDate) : 'Nenhum',
      ]),
    );
  };

  const runAction = async (id: string, fn: () => Promise<void>) => {
    setBusyId(id);
    try {
      await fn();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. 8 KPI Cards SaaS no Topo */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <KpiCard
          icon={<Users className="w-5 h-5" />}
          label="Gestores Ativos"
          value={overview?.activeManagersCount ?? 0}
          sub={`${managers.length} cadastrado(s) no total`}
          gradient="from-purple-700 to-indigo-800"
        />
        <KpiCard
          icon={<TrendingUp className="w-5 h-5" />}
          label="Receita do Mês (MRR)"
          value={formatCurrencyBRL(overview?.mrr ?? 0)}
          sub="Faturamento mensal recorrente"
          gradient="from-emerald-600 to-teal-700"
          badge="MRR"
        />
        <KpiCard
          icon={<CheckCircle2 className="w-5 h-5" />}
          label="Recebido Hoje"
          value={formatCurrencyBRL(overview?.receivedToday ?? 0)}
          sub="Mensalidades baixadas hoje"
          gradient="from-blue-600 to-indigo-700"
        />
        <KpiCard
          icon={<CreditCard className="w-5 h-5" />}
          label="A Receber Este Mês"
          value={formatCurrencyBRL(overview?.receivableThisMonth ?? 0)}
          sub="Previsão em aberto"
          gradient="from-indigo-600 to-violet-700"
        />
        <KpiCard
          icon={<Ban className="w-5 h-5" />}
          label="Gestores Inadimplentes"
          value={overview?.delinquentManagersCount ?? 0}
          sub="Vencidos ou bloqueados"
          gradient="from-rose-600 to-red-700"
          badge={(overview?.delinquentManagersCount ?? 0) > 0 ? 'Atenção' : undefined}
        />
        <KpiCard
          icon={<AlertTriangle className="w-5 h-5" />}
          label="Vencem Hoje"
          value={overview?.dueTodayCount ?? 0}
          sub="Cobranças do dia"
          gradient="from-orange-500 to-amber-600"
        />
        <KpiCard
          icon={<Clock className="w-5 h-5" />}
          label="Vencem em 7 dias"
          value={overview?.dueIn7DaysCount ?? 0}
          sub="Próximos vencimentos"
          gradient="from-amber-500 to-yellow-600"
        />
        <KpiCard
          icon={<Bike className="w-5 h-5" />}
          label="Bicicletas Guardadas"
          value={overview?.totalParkedBikesAllStations ?? 0}
          sub="Total em todos os bicicletários"
          gradient="from-emerald-500 to-green-600"
        />
      </div>

      {/* 2. Seção: Gestores que Precisam de Atenção */}
      <div className="bg-white rounded-2xl border border-rose-200/80 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 bg-gradient-to-r from-rose-50 via-amber-50 to-white border-b border-rose-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600" />
            <h3 className="font-extrabold text-slate-900 text-sm">
              Gestores que Precisam de Atenção ({attentionManagers.length})
            </h3>
          </div>
          <span className="text-[11px] font-semibold text-slate-500">
            Somente vencidos, bloqueados e vencendo em até 7 dias
          </span>
        </div>

        {attentionManagers.length === 0 ? (
          <div className="p-6 text-center text-slate-500 text-xs flex flex-col items-center gap-1.5">
            <CheckCircle2 className="w-7 h-7 text-emerald-500" />
            <span className="font-bold text-slate-700">Tudo em dia!</span>
            <span>Nenhum gestor vencido ou com vencimento nos próximos 7 dias.</span>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {attentionManagers.map((m) => (
              <div
                key={m.id}
                className={`px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 ${getBillingRowTone(m.status)}`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-extrabold text-slate-900 text-sm">{m.stationName}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${getBillingStatusBadgeClass(m.status)}`}>
                      {m.status}
                    </span>
                    {m.overdueDays > 0 && (
                      <span className="text-[11px] font-bold text-rose-700">
                        ({m.overdueDays} dia{m.overdueDays === 1 ? '' : 's'} em atraso)
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Gestor: <strong className="text-slate-700">{m.managerName}</strong> · Vencimento:{' '}
                    <strong>{formatDateBR(m.nextDueDate)}</strong> · Mensalidade:{' '}
                    <strong className="text-slate-800">{formatCurrencyBRL(m.monthlyFee)}</strong>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenPayModal(m.id)}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Marcar como Pago
                  </button>
                  <button
                    type="button"
                    disabled={busyId === m.id}
                    onClick={() => void runAction(m.id, () => onSendReminder(m))}
                    className="px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold cursor-pointer flex items-center gap-1 disabled:opacity-50"
                  >
                    <Bell className="w-3.5 h-3.5" />
                    Enviar Lembrete
                  </button>
                  <button
                    type="button"
                    disabled={busyId === m.id}
                    onClick={() => void runAction(m.id, () => onToggleBlock(m))}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1 disabled:opacity-50 ${
                      m.isBlocked
                        ? 'bg-blue-100 hover:bg-blue-200 text-blue-800'
                        : 'bg-rose-100 hover:bg-rose-200 text-rose-800'
                    }`}
                  >
                    {m.isBlocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                    {m.isBlocked ? 'Desbloquear' : 'Bloquear'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3. Seção: Pagamentos dos Gestores (Filtros + Tabela + CSV/PDF) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
                <Building2 className="w-5 h-5 text-purple-700" />
                Pagamentos dos Gestores ({filteredManagers.length})
              </h3>
              <p className="text-xs text-slate-500">
                Controle de mensalidades, vencimentos e bloqueio por bicicletário
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportCsv}
                className="flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-xs font-bold text-slate-700 rounded-xl cursor-pointer transition-colors"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                Exportar CSV
              </button>
              <button
                type="button"
                onClick={() => downloadManagerPaymentsReportPdf(filteredManagers, overview)}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer transition-colors"
              >
                <Download className="w-4 h-4" />
                Exportar Relatório PDF
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar gestor ou bicicletário..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-purple-500 outline-none"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-purple-500"
            >
              <option value="Todos">Todos os Status</option>
              <option value="Pago">Pago</option>
              <option value="A Vencer">A Vencer</option>
              <option value="Vencendo em 7 dias">Vencendo em 7 dias</option>
              <option value="Vencendo Hoje">Vencendo Hoje</option>
              <option value="Vencido">Vencido</option>
              <option value="Bloqueado">Bloqueado</option>
            </select>

            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-purple-500"
            >
              <option value="">Todos os Meses</option>
              {availableMonths.map((ym) => (
                <option key={ym} value={ym}>
                  Mês {ym.split('-').reverse().join('/')}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 text-slate-600 uppercase font-bold border-b border-slate-200">
                <th className="py-3 px-4">Gestor</th>
                <th className="py-3 px-4">Bicicletário</th>
                <th className="py-3 px-4">Plano</th>
                <th className="py-3 px-4 text-right">Valor</th>
                <th className="py-3 px-4">Vencimento</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredManagers.map((m, idx) => (
                <tr key={m.id} className={`${idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'} hover:bg-purple-50/40 transition-colors`}>
                  <td className="py-3 px-4">
                    <div className="font-bold text-slate-900">{m.managerName}</div>
                    <div className="text-[11px] text-slate-500">{m.whatsapp || m.email || 'Sem contato'}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-bold text-slate-800">{m.stationName}</div>
                    <div className="text-[11px] text-slate-400">{m.parkedBikesCount} bike(s) guardada(s)</div>
                  </td>
                  <td className="py-3 px-4 font-semibold text-slate-700">{m.plan}</td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                    {formatCurrencyBRL(m.monthlyFee)}
                  </td>
                  <td className="py-3 px-4 font-mono whitespace-nowrap">
                    <div className="font-bold text-slate-800">{formatDateBR(m.nextDueDate)}</div>
                    <div className="text-[10px] text-slate-400">Dia {m.dueDay}</div>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${getBillingStatusBadgeClass(m.status)}`}>
                      {m.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenPayModal(m.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer transition-colors"
                        title="Marcar como Pago"
                      >
                        Marcar como Pago
                      </button>
                      <button
                        type="button"
                        disabled={busyId === m.id}
                        onClick={() => void runAction(m.id, () => onSendReminder(m))}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold cursor-pointer transition-colors disabled:opacity-50"
                        title="Enviar Lembrete"
                      >
                        Lembrete
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenHistoryModal(m)}
                        className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer transition-colors"
                        title="Ver Histórico de Pagamentos"
                      >
                        <History className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={busyId === m.id}
                        onClick={() => void runAction(m.id, () => onToggleBlock(m))}
                        className={`px-2.5 py-1.5 rounded-lg font-bold cursor-pointer transition-colors disabled:opacity-50 ${
                          m.isBlocked
                            ? 'bg-blue-600 hover:bg-blue-700 text-white'
                            : 'bg-rose-100 hover:bg-rose-200 text-rose-800'
                        }`}
                        title={m.isBlocked ? 'Desbloquear Acesso' : 'Bloquear Acesso'}
                      >
                        {m.isBlocked ? 'Desbloquear' : 'Bloquear'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredManagers.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400 text-sm">
                    Nenhum gestor encontrado com os filtros selecionados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. 3 Gráficos SaaS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2">
          <RevenueLineChart series={overview?.revenueLast30Days ?? []} />
        </div>

        {/* Gráfico: Novos Gestores por Mês */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex flex-col justify-between">
          <div>
            <h4 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-blue-600" />
              Novos Gestores por Mês
            </h4>
            <p className="text-xs text-slate-400">Crescimento nos últimos 6 meses</p>
          </div>
          <div className="h-40 flex items-end gap-2 pt-4 border-b border-slate-200 mt-2">
            {(overview?.newManagersByMonth ?? []).map((item) => {
              const maxM = Math.max(1, ...(overview?.newManagersByMonth ?? []).map((x) => x.count));
              const pct = Math.round((item.count / maxM) * 100);
              return (
                <div key={item.month} className="flex-1 flex flex-col items-center justify-end h-full gap-1">
                  <span className="text-[11px] font-mono font-bold text-slate-700">{item.count}</span>
                  <div
                    style={{ height: `${Math.max(8, pct)}%` }}
                    className="w-full max-w-[32px] bg-gradient-to-t from-indigo-700 to-purple-500 rounded-t-md"
                    title={`${item.month}: ${item.count} gestor(es)`}
                  />
                  <span className="text-[10px] font-mono text-slate-400">
                    {item.month.slice(5)}/{item.month.slice(2, 4)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Gráfico: Ocupação por Bicicletário + Clientes Conectados */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h4 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                <Bike className="w-4 h-4 text-emerald-600" />
                Ocupação por Bicicletário
              </h4>
              <p className="text-xs text-slate-400">Bicicletas guardadas agora e movimento total por unidade</p>
            </div>
          </div>

          {(overview?.occupancyByStation ?? []).length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">Nenhum bicicletário cadastrado ainda.</div>
          ) : (
            <div className="space-y-3">
              {(overview?.occupancyByStation ?? []).map((st) => {
                const maxParked = Math.max(1, ...(overview?.occupancyByStation ?? []).map((x) => Math.max(x.parked, x.totalBikes)));
                const barWidth = Math.max(6, Math.round((st.parked / maxParked) * 100));
                return (
                  <div key={st.managerId} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 font-bold text-slate-800">
                        <span>{st.stationName}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] ${getBillingStatusBadgeClass(st.status)}`}>
                          {st.status}
                        </span>
                      </div>
                      <span className="font-mono font-bold text-slate-600">
                        {st.parked} guardada(s) · {st.totalBikes} total · {formatCurrencyBRL(st.monthlyRevenueBikes)}/mês
                      </span>
                    </div>
                    <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-emerald-500 to-blue-600 rounded-full transition-all"
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Clientes Conectados */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
          <div className="flex items-center justify-between mb-3">
            <h4 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              Clientes Conectados ({onlineClients.length})
            </h4>
          </div>
          {onlineClients.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              Nenhum cliente final consultando agora.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
              {onlineClients.map((c, idx) => (
                <div key={idx} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold text-slate-800">{c.name}</div>
                    <div className="text-slate-400">{c.phone}</div>
                  </div>
                  <span className="font-bold text-blue-600">{c.bikesCount} bike(s)</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
