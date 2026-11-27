import React, { useMemo, useState } from 'react';
import {
  Bike,
  CheckCircle2,
  CreditCard,
  Download,
  FileSpreadsheet,
  History,
  Plus,
  Search,
  Wallet,
} from 'lucide-react';
import type { BikeRecord, ManagerAccountRecord, ManagerPaymentRecord, OwnerSaasOverview } from '../types';
import { downloadCsvFile, getBillingStatusBadgeClass } from '../lib/billing';
import { formatCurrencyBRL, formatDateBR, getTodayYMD } from '../lib/formatters';
import { downloadManagerPaymentsReportPdf } from '../lib/pdfExport';

interface OwnerPaymentsTabProps {
  managers: ManagerAccountRecord[];
  payments: ManagerPaymentRecord[];
  bikes: BikeRecord[];
  overview: OwnerSaasOverview | null;
  onOpenPayModal: (managerId?: string | null) => void;
  onOpenHistoryModal: (manager: ManagerAccountRecord) => void;
}

export const OwnerPaymentsTab: React.FC<OwnerPaymentsTabProps> = ({
  managers,
  payments,
  bikes,
  overview,
  onOpenPayModal,
  onOpenHistoryModal,
}) => {
  const [subTab, setSubTab] = useState<'managers' | 'clients'>('managers');

  // Filtros Sub-aba 1: Pagamentos dos Gestores
  const [mgrSearch, setMgrSearch] = useState('');
  const [mgrPeriod, setMgrPeriod] = useState<'all' | 'today' | 'month' | 'custom'>('all');
  const [mgrStartDate, setMgrStartDate] = useState('');
  const [mgrEndDate, setMgrEndDate] = useState('');
  const [mgrMethod, setMgrMethod] = useState<string>('Todos');

  // Filtros Sub-aba 2: Clientes Finais (Diárias)
  const [cliSearch, setCliSearch] = useState('');
  const [cliPeriod, setCliPeriod] = useState<'all' | 'today' | 'month' | 'custom'>('all');
  const [cliStartDate, setCliStartDate] = useState('');
  const [cliEndDate, setCliEndDate] = useState('');
  const [cliStation, setCliStation] = useState<string>('Todos');
  const [cliPaymentStatus, setCliPaymentStatus] = useState<string>('Todos');

  const todayStr = getTodayYMD();
  const monthStr = todayStr.slice(0, 7);

  // Cálculos Sub-aba 1
  const managerStats = useMemo(() => {
    const receivedMonth = payments
      .filter((p) => p.paidDate.startsWith(monthStr))
      .reduce((s, p) => s + (p.amount || 0), 0);
    const receivedToday = payments
      .filter((p) => p.paidDate === todayStr)
      .reduce((s, p) => s + (p.amount || 0), 0);
    const receivedTotal = payments.reduce((s, p) => s + (p.amount || 0), 0);
    const receivable = overview?.receivableThisMonth ?? 0;
    return { receivedMonth, receivedToday, receivedTotal, receivable };
  }, [payments, monthStr, todayStr, overview]);

  const filteredPayments = useMemo(() => {
    const q = mgrSearch.trim().toLowerCase();
    return payments.filter((p) => {
      if (mgrMethod !== 'Todos' && p.paymentMethod !== mgrMethod) return false;
      if (mgrPeriod === 'today' && p.paidDate !== todayStr) return false;
      if (mgrPeriod === 'month' && !p.paidDate.startsWith(monthStr)) return false;
      if (mgrPeriod === 'custom') {
        if (mgrStartDate && p.paidDate < mgrStartDate) return false;
        if (mgrEndDate && p.paidDate > mgrEndDate) return false;
      }
      if (q) {
        const hit =
          p.managerName.toLowerCase().includes(q) ||
          p.stationName.toLowerCase().includes(q) ||
          p.referenceMonth.toLowerCase().includes(q) ||
          p.notes.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [payments, mgrSearch, mgrPeriod, mgrStartDate, mgrEndDate, mgrMethod, todayStr, monthStr]);

  const filteredManagersCharge = useMemo(() => {
    const q = mgrSearch.trim().toLowerCase();
    if (!q) return managers;
    return managers.filter(
      (m) =>
        m.managerName.toLowerCase().includes(q) ||
        m.stationName.toLowerCase().includes(q) ||
        m.status.toLowerCase().includes(q),
    );
  }, [managers, mgrSearch]);

  // Cálculos Sub-aba 2: Clientes Finais
  const stationOptions = useMemo(() => {
    const names = new Set<string>();
    bikes.forEach((b) => {
      if (b.stationName) names.add(b.stationName);
    });
    return Array.from(names).sort();
  }, [bikes]);

  const clientStats = useMemo(() => {
    const todayPaid = bikes
      .filter((b) => b.paymentStatus === 'Pago' && b.entryDate === todayStr)
      .reduce((s, b) => s + (b.feeCharged || 0), 0);
    const monthPaid = bikes
      .filter((b) => b.paymentStatus === 'Pago' && b.entryDate.startsWith(monthStr))
      .reduce((s, b) => s + (b.feeCharged || 0), 0);
    const totalPaid = bikes
      .filter((b) => b.paymentStatus === 'Pago')
      .reduce((s, b) => s + (b.feeCharged || 0), 0);
    const totalPending = bikes
      .filter((b) => b.paymentStatus === 'Pendente')
      .reduce((s, b) => s + (b.feeCharged || 0), 0);
    return { todayPaid, monthPaid, totalPaid, totalPending };
  }, [bikes, todayStr, monthStr]);

  const filteredClientBikes = useMemo(() => {
    const q = cliSearch.trim().toLowerCase();
    return bikes.filter((b) => {
      if (cliStation !== 'Todos' && (b.stationName || 'Sem bicicletário') !== cliStation) return false;
      if (cliPaymentStatus !== 'Todos' && b.paymentStatus !== cliPaymentStatus) return false;
      if (cliPeriod === 'today' && b.entryDate !== todayStr) return false;
      if (cliPeriod === 'month' && !b.entryDate.startsWith(monthStr)) return false;
      if (cliPeriod === 'custom') {
        if (cliStartDate && b.entryDate < cliStartDate) return false;
        if (cliEndDate && b.entryDate > cliEndDate) return false;
      }
      if (q) {
        const hit =
          b.serialNumber.toLowerCase().includes(q) ||
          b.clientName.toLowerCase().includes(q) ||
          b.clientPhone.toLowerCase().includes(q) ||
          (b.stationName || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [bikes, cliSearch, cliPeriod, cliStartDate, cliEndDate, cliStation, cliPaymentStatus, todayStr, monthStr]);

  const handleExportManagerPaymentsCsv = () => {
    downloadCsvFile(
      `pedalpoint-recebimentos-gestores-${todayStr}.csv`,
      ['Data Pagto', 'Referência', 'Gestor', 'Bicicletário', 'Método', 'Venc. Quitado', 'Valor', 'Observações', 'Registrado Por'],
      filteredPayments.map((p) => [
        formatDateBR(p.paidDate),
        p.referenceMonth,
        p.managerName,
        p.stationName,
        p.paymentMethod,
        formatDateBR(p.dueDateSnapshot),
        p.amount.toFixed(2),
        p.notes,
        p.recordedBy,
      ]),
    );
  };

  const handleExportClientPaymentsCsv = () => {
    downloadCsvFile(
      `pedalpoint-diarias-clientes-${todayStr}.csv`,
      ['Série', 'Cliente', 'Telefone', 'Bicicletário', 'Data Entrada', 'Status Bike', 'Pagamento', 'Valor'],
      filteredClientBikes.map((b) => [
        b.serialNumber,
        b.clientName,
        b.clientPhone,
        b.stationName || 'Principal',
        formatDateBR(b.entryDate),
        b.status,
        b.paymentStatus,
        (b.feeCharged || 0).toFixed(2),
      ]),
    );
  };

  return (
    <div className="space-y-6">
      {/* Seletor das 2 sub-abas */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2 p-1.5 bg-slate-200/80 rounded-2xl">
          <button
            type="button"
            onClick={() => setSubTab('managers')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              subTab === 'managers' ? 'bg-white text-purple-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CreditCard className="w-4 h-4 text-purple-700" />
            <span>Pagamentos dos Gestores (Mensalidades)</span>
            <span className="px-2 py-0.5 rounded-full text-[11px] bg-purple-100 text-purple-800 font-extrabold">
              {payments.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('clients')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              subTab === 'clients' ? 'bg-white text-purple-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Bike className="w-4 h-4 text-emerald-600" />
            <span>Pagamentos dos Clientes Finais (Diárias)</span>
            <span className="px-2 py-0.5 rounded-full text-[11px] bg-emerald-100 text-emerald-800 font-extrabold">
              {bikes.length}
            </span>
          </button>
        </div>

        {subTab === 'managers' && (
          <button
            type="button"
            onClick={() => onOpenPayModal(null)}
            disabled={managers.length === 0}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            Registrar Pagamento Manual (Pix / Dinheiro / Cartão)
          </button>
        )}
      </div>

      {/* ─── SUB-ABA 1: PAGAMENTOS DOS GESTORES ──────────────────────────────── */}
      {subTab === 'managers' && (
        <div className="space-y-6">
          {/* Cards de resumo */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-emerald-200 shadow-sm p-4">
              <div className="text-[11px] font-bold text-emerald-600 uppercase">Recebido Hoje</div>
              <div className="text-2xl font-black text-emerald-700 mt-1">{formatCurrencyBRL(managerStats.receivedToday)}</div>
            </div>
            <div className="bg-white rounded-2xl border border-blue-200 shadow-sm p-4">
              <div className="text-[11px] font-bold text-blue-600 uppercase">Recebido Este Mês</div>
              <div className="text-2xl font-black text-blue-700 mt-1">{formatCurrencyBRL(managerStats.receivedMonth)}</div>
            </div>
            <div className="bg-white rounded-2xl border border-amber-200 shadow-sm p-4">
              <div className="text-[11px] font-bold text-amber-600 uppercase">A Receber Este Mês</div>
              <div className="text-2xl font-black text-amber-700 mt-1">{formatCurrencyBRL(managerStats.receivable)}</div>
            </div>
            <div className="bg-white rounded-2xl border border-purple-200 shadow-sm p-4">
              <div className="text-[11px] font-bold text-purple-600 uppercase">Total Histórico</div>
              <div className="text-2xl font-black text-purple-700 mt-1">{formatCurrencyBRL(managerStats.receivedTotal)}</div>
            </div>
          </div>

          {/* Situação atual dos gestores para baixa rápida */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-extrabold text-slate-800 text-sm">Cobranças Mensais dos Gestores ({filteredManagersCharge.length})</h3>
              <button
                type="button"
                onClick={() => downloadManagerPaymentsReportPdf(filteredManagersCharge, overview)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold rounded-lg cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Exportar PDF Gestores
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 uppercase font-bold border-b border-slate-200">
                    <th className="py-2.5 px-4">Gestor / Bicicletário</th>
                    <th className="py-2.5 px-4">Plano</th>
                    <th className="py-2.5 px-4">Vencimento</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4 text-right">Mensalidade</th>
                    <th className="py-2.5 px-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredManagersCharge.map((m, idx) => (
                    <tr key={m.id} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                      <td className="py-2.5 px-4">
                        <div className="font-bold text-slate-900">{m.stationName}</div>
                        <div className="text-slate-500">{m.managerName}</div>
                      </td>
                      <td className="py-2.5 px-4 font-semibold">{m.plan}</td>
                      <td className="py-2.5 px-4 font-mono">{formatDateBR(m.nextDueDate)}</td>
                      <td className="py-2.5 px-4">
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${getBillingStatusBadgeClass(m.status)}`}>
                          {m.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold">{formatCurrencyBRL(m.monthlyFee)}</td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenPayModal(m.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Marcar como Pago
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenHistoryModal(m)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer inline-flex items-center gap-1"
                        >
                          <History className="w-3.5 h-3.5" />
                          Histórico
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Histórico completo de pagamentos recebidos */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-extrabold text-slate-800 text-sm flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-emerald-600" />
                  Histórico Completo de Recebimentos ({filteredPayments.length})
                </h3>
                <button
                  type="button"
                  onClick={handleExportManagerPaymentsCsv}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-xs font-bold text-slate-700 rounded-lg cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                  Exportar CSV
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={mgrSearch}
                    onChange={(e) => setMgrSearch(e.target.value)}
                    placeholder="Buscar gestor, bicicletário ou ref..."
                    className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
                <select
                  value={mgrPeriod}
                  onChange={(e) => setMgrPeriod(e.target.value as 'all' | 'today' | 'month' | 'custom')}
                  className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl font-semibold text-slate-700"
                >
                  <option value="all">Todo o Período</option>
                  <option value="today">Hoje</option>
                  <option value="month">Este Mês</option>
                  <option value="custom">Período Personalizado</option>
                </select>
                <select
                  value={mgrMethod}
                  onChange={(e) => setMgrMethod(e.target.value)}
                  className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl font-semibold text-slate-700"
                >
                  <option value="Todos">Todas as Formas</option>
                  <option value="Pix">Pix</option>
                  <option value="Dinheiro">Dinheiro</option>
                  <option value="Cartão">Cartão</option>
                  <option value="Transferência">Transferência</option>
                </select>
              </div>

              {mgrPeriod === 'custom' && (
                <div className="flex flex-wrap gap-2 items-center text-xs">
                  <span className="font-bold text-slate-500">De:</span>
                  <input type="date" value={mgrStartDate} onChange={(e) => setMgrStartDate(e.target.value)} className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg" />
                  <span className="font-bold text-slate-500">Até:</span>
                  <input type="date" value={mgrEndDate} onChange={(e) => setMgrEndDate(e.target.value)} className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg" />
                </div>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 uppercase font-bold border-b border-slate-200">
                    <th className="py-2.5 px-4">Data</th>
                    <th className="py-2.5 px-4">Bicicletário / Gestor</th>
                    <th className="py-2.5 px-4">Referência</th>
                    <th className="py-2.5 px-4">Método</th>
                    <th className="py-2.5 px-4">Obs.</th>
                    <th className="py-2.5 px-4 text-right">Valor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPayments.map((p, idx) => (
                    <tr key={p.id} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                      <td className="py-2.5 px-4 font-mono whitespace-nowrap">{formatDateBR(p.paidDate)}</td>
                      <td className="py-2.5 px-4">
                        <div className="font-bold text-slate-900">{p.stationName}</div>
                        <div className="text-slate-500">{p.managerName}</div>
                      </td>
                      <td className="py-2.5 px-4 font-semibold">{p.referenceMonth}</td>
                      <td className="py-2.5 px-4">
                        <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-bold">{p.paymentMethod}</span>
                      </td>
                      <td className="py-2.5 px-4 text-slate-500">{p.notes || '-'}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-extrabold text-emerald-700">
                        {formatCurrencyBRL(p.amount)}
                      </td>
                    </tr>
                  ))}
                  {filteredPayments.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-400">
                        Nenhum pagamento de mensalidade registrado ainda.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ─── SUB-ABA 2: PAGAMENTOS DOS CLIENTES FINAIS (DIÁRIAS) ─────────────── */}
      {subTab === 'clients' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-emerald-200 shadow-sm p-4">
              <div className="text-[11px] font-bold text-emerald-600 uppercase">Hoje</div>
              <div className="text-2xl font-black text-emerald-700 mt-1">{formatCurrencyBRL(clientStats.todayPaid)}</div>
            </div>
            <div className="bg-white rounded-2xl border border-blue-200 shadow-sm p-4">
              <div className="text-[11px] font-bold text-blue-600 uppercase">Este Mês</div>
              <div className="text-2xl font-black text-blue-700 mt-1">{formatCurrencyBRL(clientStats.monthPaid)}</div>
            </div>
            <div className="bg-white rounded-2xl border border-purple-200 shadow-sm p-4">
              <div className="text-[11px] font-bold text-purple-600 uppercase">Total</div>
              <div className="text-2xl font-black text-purple-700 mt-1">{formatCurrencyBRL(clientStats.totalPaid)}</div>
            </div>
            <div className="bg-white rounded-2xl border border-amber-200 shadow-sm p-4">
              <div className="text-[11px] font-bold text-amber-600 uppercase">Em Aberto (Pendente)</div>
              <div className="text-2xl font-black text-amber-700 mt-1">{formatCurrencyBRL(clientStats.totalPending)}</div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-extrabold text-slate-800 text-sm">
                  Diárias das Bicicletas — Todos os Bicicletários ({filteredClientBikes.length})
                </h3>
                <button
                  type="button"
                  onClick={handleExportClientPaymentsCsv}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-xs font-bold text-slate-700 rounded-lg cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                  Exportar CSV
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={cliSearch}
                    onChange={(e) => setCliSearch(e.target.value)}
                    placeholder="Buscar série, cliente ou telefone..."
                    className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
                <select
                  value={cliStation}
                  onChange={(e) => setCliStation(e.target.value)}
                  className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl font-semibold text-slate-700"
                >
                  <option value="Todos">Todos os Bicicletários</option>
                  {stationOptions.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
                <select
                  value={cliPaymentStatus}
                  onChange={(e) => setCliPaymentStatus(e.target.value)}
                  className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl font-semibold text-slate-700"
                >
                  <option value="Todos">Pago e Pendente</option>
                  <option value="Pago">Somente Pago</option>
                  <option value="Pendente">Somente Pendente</option>
                </select>
                <select
                  value={cliPeriod}
                  onChange={(e) => setCliPeriod(e.target.value as 'all' | 'today' | 'month' | 'custom')}
                  className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl font-semibold text-slate-700"
                >
                  <option value="all">Todo o Período</option>
                  <option value="today">Hoje</option>
                  <option value="month">Este Mês</option>
                  <option value="custom">Personalizado</option>
                </select>
              </div>

              {cliPeriod === 'custom' && (
                <div className="flex flex-wrap gap-2 items-center text-xs">
                  <span className="font-bold text-slate-500">De:</span>
                  <input type="date" value={cliStartDate} onChange={(e) => setCliStartDate(e.target.value)} className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg" />
                  <span className="font-bold text-slate-500">Até:</span>
                  <input type="date" value={cliEndDate} onChange={(e) => setCliEndDate(e.target.value)} className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg" />
                </div>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 uppercase font-bold border-b border-slate-200">
                    <th className="py-2.5 px-4">Série</th>
                    <th className="py-2.5 px-4">Cliente</th>
                    <th className="py-2.5 px-4">Bicicletário</th>
                    <th className="py-2.5 px-4">Entrada</th>
                    <th className="py-2.5 px-4">Pagamento</th>
                    <th className="py-2.5 px-4 text-right">Valor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredClientBikes.map((b, idx) => (
                    <tr key={b.id} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                      <td className="py-2.5 px-4 font-mono font-bold text-blue-700">{b.serialNumber}</td>
                      <td className="py-2.5 px-4">
                        <div className="font-bold text-slate-800">{b.clientName}</div>
                        <div className="text-slate-400 font-mono">{b.clientPhone}</div>
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-slate-700">{b.stationName || 'Principal'}</td>
                      <td className="py-2.5 px-4 font-mono">{formatDateBR(b.entryDate)} {b.entryTime}</td>
                      <td className="py-2.5 px-4">
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${b.paymentStatus === 'Pago' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                          {b.paymentStatus}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold">{formatCurrencyBRL(b.feeCharged)}</td>
                    </tr>
                  ))}
                  {filteredClientBikes.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-400">
                        Nenhum lançamento encontrado neste período.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
