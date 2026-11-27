import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bike,
  Building2,
  CheckCircle2,
  CreditCard,
  Download,
  FileSpreadsheet,
  LogOut,
  Monitor,
  QrCode,
  RefreshCw,
  Shield,
  TrendingUp,
} from 'lucide-react';
import type {
  AdminStats,
  AuthSession,
  BikeRecord,
  ManagerAccountRecord,
  ManagerBillingSummary,
  PricingSettings,
  UserAccount,
} from '../types';
import { downloadCsvFile, getBillingStatusBadgeClass } from '../lib/billing';
import { formatCurrencyBRL, formatDateBR, getTodayYMD } from '../lib/formatters';
import { downloadAdminReportPdf } from '../lib/pdfExport';
import { BillingBanner, ManagerSelfPaymentModal } from './BillingBanner';
import { PricingConfigTab, RecordsManagementTab } from './OwnerAdminModules';
import { ReceiptModal } from './ReceiptModal';

interface ManagerDashboardProps {
  session: AuthSession;
  onLogout: () => void;
}

export const ManagerDashboard: React.FC<ManagerDashboardProps> = ({ session, onLogout }) => {
  const [tab, setTab] = useState<'overview' | 'records' | 'payments' | 'settings'>('overview');
  const [loading, setLoading] = useState(true);
  const [billing, setBilling] = useState<ManagerBillingSummary | null>(session.billing ?? null);
  const [managerDetails, setManagerDetails] = useState<ManagerAccountRecord | null>(null);
  const [operatorUser, setOperatorUser] = useState<UserAccount | null>(null);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [bikes, setBikes] = useState<BikeRecord[]>([]);
  const [settings, setSettings] = useState<PricingSettings | null>(null);
  const [receiptBike, setReceiptBike] = useState<BikeRecord | null>(null);
  const [payModalOpen, setPayModalOpen] = useState(false);

  const authHeaders = useMemo<Record<string, string>>(
    () => (session.token && session.token !== '__cookie__' ? { Authorization: `Bearer ${session.token}` } : {}),
    [session.token],
  );

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/manager/session', {
        headers: authHeaders,
        credentials: 'include',
      });
      if (res.status === 401 || res.status === 403) {
        onLogout();
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as {
        billing?: ManagerBillingSummary | null;
        manager?: ManagerAccountRecord | null;
        operatorUser?: UserAccount | null;
        stats?: AdminStats | null;
        bikes?: BikeRecord[];
        settings?: PricingSettings | null;
      };
      if (data.billing !== undefined) setBilling(data.billing);
      if (data.manager !== undefined) setManagerDetails(data.manager);
      if (data.operatorUser !== undefined) setOperatorUser(data.operatorUser);
      if (data.stats !== undefined) setStats(data.stats);
      if (data.bikes) setBikes(data.bikes);
      if (data.settings) setSettings(data.settings);
    } catch {
      // silencia offline
    } finally {
      setLoading(false);
    }
  }, [authHeaders, onLogout]);

  useEffect(() => {
    void refresh();
    const id = window.setInterval(() => void refresh(), 25000);
    return () => window.clearInterval(id);
  }, [refresh]);

  const todayStr = getTodayYMD();
  const monthStr = todayStr.slice(0, 7);

  const clientPaymentsSummary = useMemo(() => {
    const todayTotal = bikes
      .filter((b) => b.paymentStatus === 'Pago' && b.entryDate === todayStr)
      .reduce((s, b) => s + (b.feeCharged || 0), 0);
    const monthTotal = bikes
      .filter((b) => b.paymentStatus === 'Pago' && b.entryDate.startsWith(monthStr))
      .reduce((s, b) => s + (b.feeCharged || 0), 0);
    const allTotal = bikes
      .filter((b) => b.paymentStatus === 'Pago')
      .reduce((s, b) => s + (b.feeCharged || 0), 0);
    const pendingTotal = bikes
      .filter((b) => b.paymentStatus === 'Pendente')
      .reduce((s, b) => s + (b.feeCharged || 0), 0);
    return { todayTotal, monthTotal, allTotal, pendingTotal };
  }, [bikes, todayStr, monthStr]);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Header do Painel do Gestor */}
      <header className="bg-gradient-to-r from-indigo-950 via-purple-900 to-indigo-900 text-white px-4 py-4 shadow-xl">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <Shield className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <div className="font-black text-base sm:text-lg leading-none flex items-center gap-2 flex-wrap">
                <span>Painel do Gestor</span>
                {billing?.stationName && (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/15 text-purple-100 border border-white/20">
                    🏢 {billing.stationName}
                  </span>
                )}
              </div>
              <div className="text-purple-200 text-xs mt-0.5">
                Gestor: {session.user.fullName} (@{session.user.username})
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPayModalOpen(true)}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <CreditCard className="w-3.5 h-3.5 text-emerald-300" />
              Mensalidade
            </button>
            <button
              type="button"
              onClick={() => void refresh()}
              className="p-2 rounded-xl bg-purple-800 hover:bg-purple-700 cursor-pointer"
              title="Atualizar dados"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sair
            </button>
          </div>
        </div>
      </header>

      {/* Banner Fixo Obrigatório de Vencimento */}
      <BillingBanner billing={billing} variant="manager" onOpenPayment={() => setPayModalOpen(true)} />

      {/* Navegação por abas */}
      <div className="bg-white border-b border-slate-200 px-4">
        <div className="max-w-6xl mx-auto flex overflow-x-auto">
          {[
            { id: 'overview', label: 'Visão Geral', icon: '📊' },
            { id: 'records', label: 'Registros', icon: '📝' },
            { id: 'payments', label: 'Pagamentos', icon: '💰' },
            { id: 'settings', label: 'Bicicletário & Tarifas', icon: '⚙️' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`flex items-center gap-2 px-5 py-4 text-sm font-semibold whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                tab === t.id
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <span>{t.icon}</span>
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      <main className="max-w-6xl w-full mx-auto px-4 py-6 flex-1">
        {loading ? (
          <div className="py-20 text-center text-slate-400 text-sm">Carregando dados do seu bicicletário...</div>
        ) : (
          <>
            {tab === 'overview' && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-gradient-to-br from-emerald-500 to-green-600 rounded-2xl p-5 text-white shadow-md">
                    <div className="text-xs font-bold uppercase opacity-80">Guardadas Agora</div>
                    <div className="text-3xl font-black mt-1">{stats?.totalParked ?? 0}</div>
                    <div className="text-xs opacity-80 mt-0.5">de {settings?.maxCapacity ?? 100} vagas ({stats?.occupancyRate ?? 0}%)</div>
                  </div>
                  <div className="bg-gradient-to-br from-blue-600 to-indigo-700 rounded-2xl p-5 text-white shadow-md">
                    <div className="text-xs font-bold uppercase opacity-80">Faturamento Hoje</div>
                    <div className="text-3xl font-black mt-1">{formatCurrencyBRL(stats?.dailyRevenue ?? 0)}</div>
                    <div className="text-xs opacity-80 mt-0.5">Diárias do dia</div>
                  </div>
                  <div className="bg-gradient-to-br from-purple-700 to-indigo-800 rounded-2xl p-5 text-white shadow-md">
                    <div className="text-xs font-bold uppercase opacity-80">Faturamento Mês</div>
                    <div className="text-3xl font-black mt-1">{formatCurrencyBRL(stats?.monthlyRevenue ?? 0)}</div>
                    <div className="text-xs opacity-80 mt-0.5">Total mensal</div>
                  </div>
                  <div className="bg-gradient-to-br from-amber-500 to-orange-600 rounded-2xl p-5 text-white shadow-md">
                    <div className="text-xs font-bold uppercase opacity-80">Diárias Pendentes</div>
                    <div className="text-3xl font-black mt-1">{stats?.pendingPaymentsCount ?? 0}</div>
                    <div className="text-xs opacity-80 mt-0.5">{formatCurrencyBRL(stats?.pendingPaymentsAmount ?? 0)}</div>
                  </div>
                </div>

                {/* Exportar Relatórios do Bicicletário */}
                {stats && (
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                          <TrendingUp className="w-4 h-4 text-indigo-700" />
                          Receita dos Últimos Dias ({billing?.stationName || 'Meu Bicicletário'})
                        </h3>
                        <p className="text-xs text-slate-400">Movimento consolidado do seu bicicletário</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            downloadCsvFile(
                              `bicicletario-registros-${todayStr}.csv`,
                              ['Série', 'Cliente', 'Modelo', 'Entrada', 'Status', 'Pagamento', 'Valor'],
                              bikes.map((b) => [
                                b.serialNumber,
                                b.clientName,
                                b.bikeModel,
                                `${formatDateBR(b.entryDate)} ${b.entryTime}`,
                                b.status,
                                b.paymentStatus,
                                (b.feeCharged || 0).toFixed(2),
                              ]),
                            )
                          }
                          className="px-3 py-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-1.5 cursor-pointer"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                          Exportar CSV
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadAdminReportPdf(stats, bikes)}
                          className="px-3 py-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Exportar PDF
                        </button>
                      </div>
                    </div>

                    {stats.dailyRevenueSeries.length === 0 ? (
                      <div className="py-10 text-center text-xs text-slate-400">
                        Ainda não há histórico de entradas neste bicicletário.
                      </div>
                    ) : (
                      <div className="h-40 flex items-end gap-2 pt-4 border-b border-slate-200">
                        {stats.dailyRevenueSeries.map((d) => {
                          const maxRev = Math.max(1, ...stats.dailyRevenueSeries.map((x) => x.revenue));
                          const hPct = Math.round((d.revenue / maxRev) * 100);
                          return (
                            <div key={d.date} className="flex-1 flex flex-col items-center justify-end h-full gap-1">
                              <span className="text-[10px] font-mono text-slate-500">{formatCurrencyBRL(d.revenue).replace('R$', '')}</span>
                              <div
                                style={{ height: `${Math.max(8, hPct)}%` }}
                                className="w-full max-w-[30px] bg-gradient-to-t from-indigo-700 to-emerald-500 rounded-t-md"
                                title={`${formatDateBR(d.date)}: ${formatCurrencyBRL(d.revenue)}`}
                              />
                              <span className="text-[10px] font-mono text-slate-400">{formatDateBR(d.date).slice(0, 5)}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {tab === 'records' && (
              <RecordsManagementTab
                token={session.token === '__cookie__' ? '' : session.token}
                bikes={bikes}
                onRefresh={refresh}
                onOpenReceipt={setReceiptBike}
                apiPrefix="/api/manager"
                allowDeleteAll={true}
                showStationColumn={false}
              />
            )}

            {tab === 'payments' && (
              <div className="space-y-6">
                {/* Bloco Mensalidade PedalPoint */}
                {billing && (
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="font-extrabold text-slate-900 text-base">Minha Mensalidade PedalPoint</h3>
                        <p className="text-xs text-slate-500">
                          Plano {billing.plan} · Valor: {formatCurrencyBRL(billing.monthlyFee)} · Vencimento: {formatDateBR(billing.nextDueDate)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`px-3 py-1 rounded-full text-xs font-bold ${getBillingStatusBadgeClass(billing.status)}`}>
                          {billing.status}
                        </span>
                        <button
                          type="button"
                          onClick={() => setPayModalOpen(true)}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <QrCode className="w-4 h-4" />
                          Ver Pagamento / Pix
                        </button>
                      </div>
                    </div>

                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-100 text-slate-600 uppercase font-bold border-b border-slate-200">
                            <th className="py-2.5 px-4">Data</th>
                            <th className="py-2.5 px-4">Referência</th>
                            <th className="py-2.5 px-4">Método</th>
                            <th className="py-2.5 px-4 text-right">Valor</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {billing.payments.map((p) => (
                            <tr key={p.id}>
                              <td className="py-2.5 px-4 font-mono">{formatDateBR(p.paidDate)}</td>
                              <td className="py-2.5 px-4 font-semibold">{p.referenceMonth}</td>
                              <td className="py-2.5 px-4">{p.paymentMethod}</td>
                              <td className="py-2.5 px-4 text-right font-mono font-bold text-emerald-700">{formatCurrencyBRL(p.amount)}</td>
                            </tr>
                          ))}
                          {billing.payments.length === 0 && (
                            <tr>
                              <td colSpan={4} className="py-6 text-center text-slate-400">
                                Nenhuma fatura paga registrada até o momento.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Diárias recebidas dos clientes finais */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-white rounded-2xl border border-emerald-200 shadow-sm p-4">
                    <div className="text-[11px] font-bold text-emerald-600 uppercase">Diárias Hoje</div>
                    <div className="text-2xl font-black text-emerald-700 mt-1">{formatCurrencyBRL(clientPaymentsSummary.todayTotal)}</div>
                  </div>
                  <div className="bg-white rounded-2xl border border-blue-200 shadow-sm p-4">
                    <div className="text-[11px] font-bold text-blue-600 uppercase">Diárias Este Mês</div>
                    <div className="text-2xl font-black text-blue-700 mt-1">{formatCurrencyBRL(clientPaymentsSummary.monthTotal)}</div>
                  </div>
                  <div className="bg-white rounded-2xl border border-purple-200 shadow-sm p-4">
                    <div className="text-[11px] font-bold text-purple-600 uppercase">Total Recebido</div>
                    <div className="text-2xl font-black text-purple-700 mt-1">{formatCurrencyBRL(clientPaymentsSummary.allTotal)}</div>
                  </div>
                  <div className="bg-white rounded-2xl border border-amber-200 shadow-sm p-4">
                    <div className="text-[11px] font-bold text-amber-600 uppercase">Pendentes</div>
                    <div className="text-2xl font-black text-amber-700 mt-1">{formatCurrencyBRL(clientPaymentsSummary.pendingTotal)}</div>
                  </div>
                </div>
              </div>
            )}

            {tab === 'settings' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-2 text-xs">
                    <div className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-purple-700" />
                      Dados do Bicicletário
                    </div>
                    <div><strong className="text-slate-600">Unidade:</strong> {managerDetails?.stationName || billing?.stationName || 'Bicicletário'}</div>
                    <div><strong className="text-slate-600">Endereço:</strong> {managerDetails?.address || billing?.address || 'Não informado'}</div>
                    <div><strong className="text-slate-600">Gestor:</strong> {managerDetails?.managerName || session.user.fullName}</div>
                  </div>
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-2 text-xs">
                    <div className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                      <Monitor className="w-4 h-4 text-emerald-600" />
                      Operador Vinculado
                    </div>
                    {operatorUser ? (
                      <>
                        <div><strong className="text-slate-600">Nome:</strong> {operatorUser.fullName}</div>
                        <div><strong className="text-slate-600">Login:</strong> <code>@{operatorUser.username}</code></div>
                        <div>
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${operatorUser.active ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                            {operatorUser.active ? 'Ativo' : 'Pausado'}
                          </span>
                        </div>
                      </>
                    ) : (
                      <p className="text-slate-400">Nenhum operador vinculado.</p>
                    )}
                  </div>
                </div>

                <PricingConfigTab
                  token={session.token === '__cookie__' ? '' : session.token}
                  settings={settings}
                  onRefresh={refresh}
                  endpoint="/api/manager/settings"
                />
              </div>
            )}
          </>
        )}
      </main>

      <ReceiptModal bike={receiptBike} onClose={() => setReceiptBike(null)} />
      <ManagerSelfPaymentModal
        billing={billing}
        open={payModalOpen}
        onClose={() => setPayModalOpen(false)}
        onRefresh={refresh}
      />
    </div>
  );
};
