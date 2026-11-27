import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Bike,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Database,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  KeyRound,
  Lock,
  LogOut,
  Monitor,
  Receipt,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Upload,
  X,
} from 'lucide-react';
import type {
  ActiveSessionInfo,
  AdminStats,
  BikeRecord,
  PricingSettings,
} from '../types';
import { downloadCsvFile } from '../lib/billing';
import { formatCurrencyBRL, formatDateBR, getTodayYMD } from '../lib/formatters';
import { downloadAdminReportPdf } from '../lib/pdfExport';
import { AnimatedDeleteButton } from './AnimatedDeleteButton';

export { AnimatedDeleteButton, AnimatedDeleteButton as DeleteButton } from './AnimatedDeleteButton';

// ─── Gráficos + Exportação CSV/PDF na Visão Geral ────────────────────────────
export function OwnerAnalyticsSection({
  stats,
  bikes,
}: {
  stats: AdminStats | null;
  bikes: BikeRecord[];
}) {
  if (!stats) return null;

  const handleExportCsv = () => {
    const header =
      'Serie,Cliente,Telefone,Modelo,Cor,EntradaData,EntradaHora,SaidaData,SaidaHora,Status,Valor,Pagamento\n';
    const rows = bikes
      .map((b) =>
        [
          b.serialNumber,
          `"${(b.clientName || '').replace(/"/g, '""')}"`,
          `"${b.clientPhone || ''}"`,
          `"${(b.bikeModel || '').replace(/"/g, '""')}"`,
          `"${(b.bikeColor || '').replace(/"/g, '""')}"`,
          b.entryDate,
          b.entryTime,
          b.exitDate || '',
          b.exitTime || '',
          b.status,
          (b.feeCharged || 0).toFixed(2),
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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-bold text-slate-700 text-sm">
          📈 Relatórios Financeiros & Ocupação por Hora
        </h3>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-xs font-bold text-slate-700 rounded-lg cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            Exportar CSV
          </button>
          <button
            type="button"
            onClick={() => downloadAdminReportPdf(stats, bikes)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold rounded-lg shadow-xs cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar Relatório PDF
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h4 className="text-sm font-bold text-slate-800">Ocupação e Fluxo por Hora (Hoje)</h4>
              <p className="text-xs text-slate-400">Entradas (azul) e saídas (verde)</p>
            </div>
            <span className="text-xs font-mono font-bold text-purple-700">
              {stats.occupancyRate}% ocupado
            </span>
          </div>
          <div className="h-40 flex items-end gap-1.5 pt-4 border-b border-slate-200">
            {stats.hourlyOccupancy.map((h) => {
              const maxVal = Math.max(
                1,
                ...stats.hourlyOccupancy.map((x) => Math.max(x.entries, x.exits)),
              );
              const entryH = Math.round((h.entries / maxVal) * 100);
              const exitH = Math.round((h.exits / maxVal) * 100);
              return (
                <div key={h.hour} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                  <div className="w-full flex items-end justify-center gap-0.5 h-28">
                    <div
                      style={{ height: `${Math.max(4, entryH)}%` }}
                      title={`${h.hour}: ${h.entries} entradas`}
                      className="w-2 bg-blue-600 rounded-t-xs"
                    />
                    <div
                      style={{ height: `${Math.max(4, exitH)}%` }}
                      title={`${h.hour}: ${h.exits} saídas`}
                      className="w-2 bg-emerald-500 rounded-t-xs"
                    />
                  </div>
                  <span className="text-[9px] font-mono text-slate-400">{h.hour}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow">
          <div className="mb-4">
            <h4 className="text-sm font-bold text-slate-800">Receita dos Últimos Dias</h4>
            <p className="text-xs text-slate-400">Faturamento consolidado por data de entrada</p>
          </div>
          {stats.dailyRevenueSeries.length === 0 ? (
            <div className="h-40 flex items-center justify-center text-xs text-slate-400">
              Ainda não há histórico suficiente para exibir o gráfico.
            </div>
          ) : (
            <div className="h-40 flex items-end gap-2 pt-4 border-b border-slate-200">
              {stats.dailyRevenueSeries.map((d) => {
                const maxRev = Math.max(1, ...stats.dailyRevenueSeries.map((x) => x.revenue));
                const barH = Math.round((d.revenue / maxRev) * 100);
                return (
                  <div key={d.date} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                    <span className="text-[9px] font-mono text-slate-500 tabular-nums">
                      {formatCurrencyBRL(d.revenue).replace('R$', '')}
                    </span>
                    <div
                      style={{ height: `${Math.max(8, barH)}%` }}
                      title={`${formatDateBR(d.date)}: ${formatCurrencyBRL(d.revenue)} (${d.count} bikes)`}
                      className="w-full max-w-[28px] bg-gradient-to-t from-purple-700 to-emerald-500 rounded-t-md"
                    />
                    <span className="text-[9px] font-mono text-slate-400">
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
  );
}

// ─── Gerenciamento Completo de Registros (Profissional: Resumo, Filtros, Ordenação, Paginação) ─
export function RecordsManagementTab({
  token,
  bikes,
  onRefresh,
  onOpenReceipt,
  apiPrefix = '/api/admin',
  allowDeleteAll = true,
  showStationColumn = true,
}: {
  token: string;
  bikes: BikeRecord[];
  onRefresh: () => Promise<void>;
  onOpenReceipt: (bike: BikeRecord) => void;
  apiPrefix?: '/api/admin' | '/api/manager';
  allowDeleteAll?: boolean;
  showStationColumn?: boolean;
}) {
  const [search, setSearch] = useState('');
  const [stationFilter, setStationFilter] = useState('Todas');
  const [statusFilter, setStatusFilter] = useState<'Todos' | 'Guardada' | 'Retirada' | 'Pendente'>('Todos');
  const [dateRangeMode, setDateRangeMode] = useState<'all' | 'today' | 'week' | 'month' | 'custom'>('all');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [sortField, setSortField] = useState<'entryIso' | 'serialNumber' | 'clientName' | 'feeCharged'>('entryIso');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [detailBike, setDetailBike] = useState<BikeRecord | null>(null);
  const [editingBike, setEditingBike] = useState<BikeRecord | null>(null);
  const deletedAllCountRef = useRef(0);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const authHeaders = useMemo<Record<string, string>>(
    () =>
      token
        ? { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
        : { 'Content-Type': 'application/json' },
    [token],
  );

  const showMsg = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => setFeedback(null), 4000);
  };

  const stationOptions = useMemo(() => {
    const set = new Set<string>();
    bikes.forEach((b) => {
      if (b.stationName) set.add(b.stationName);
    });
    return Array.from(set).sort();
  }, [bikes]);

  const todayStr = getTodayYMD();
  const weekAgoStr = useMemo(() => {
    const [y, m, d] = todayStr.split('-').map(Number);
    const ts = Date.UTC(y, m - 1, d) - 6 * 86400000;
    return new Date(ts).toISOString().slice(0, 10);
  }, [todayStr]);
  const monthPrefix = todayStr.slice(0, 7);

  const filteredBikes = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = bikes.filter((b) => {
      if (stationFilter !== 'Todas' && (b.stationName || 'Principal') !== stationFilter) return false;
      if (statusFilter === 'Guardada' && b.status !== 'Guardada') return false;
      if (statusFilter === 'Retirada' && b.status !== 'Retirada') return false;
      if (statusFilter === 'Pendente' && b.paymentStatus !== 'Pendente') return false;

      if (dateRangeMode === 'today' && b.entryDate !== todayStr) return false;
      if (dateRangeMode === 'week' && (b.entryDate < weekAgoStr || b.entryDate > todayStr)) return false;
      if (dateRangeMode === 'month' && !b.entryDate.startsWith(monthPrefix)) return false;
      if (dateRangeMode === 'custom') {
        if (customStartDate && b.entryDate < customStartDate) return false;
        if (customEndDate && b.entryDate > customEndDate) return false;
      }

      if (q) {
        const hit =
          (b.serialNumber || '').toLowerCase().includes(q) ||
          (b.clientName || '').toLowerCase().includes(q) ||
          (b.bikeModel || '').toLowerCase().includes(q) ||
          (b.clientPhone || '').toLowerCase().includes(q) ||
          (b.stationName || '').toLowerCase().includes(q) ||
          (b.createdBy || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'feeCharged') {
        cmp = (a.feeCharged || 0) - (b.feeCharged || 0);
      } else if (sortField === 'serialNumber') {
        cmp = a.serialNumber.localeCompare(b.serialNumber);
      } else if (sortField === 'clientName') {
        cmp = a.clientName.localeCompare(b.clientName);
      } else {
        cmp = new Date(a.entryIso).getTime() - new Date(b.entryIso).getTime();
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return list;
  }, [
    bikes,
    search,
    stationFilter,
    statusFilter,
    dateRangeMode,
    customStartDate,
    customEndDate,
    todayStr,
    weekAgoStr,
    monthPrefix,
    sortField,
    sortDir,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredBikes.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedBikes = filteredBikes.slice((safePage - 1) * pageSize, safePage * pageSize);

  const summary = useMemo(() => {
    const parkedNow = filteredBikes.filter((b) => b.status === 'Guardada').length;
    const finishedToday = filteredBikes.filter((b) => b.status === 'Retirada' && b.exitDate === todayStr).length;
    const totalRevenue = filteredBikes.reduce((s, b) => s + (b.feeCharged || 0), 0);
    return {
      total: filteredBikes.length,
      parkedNow,
      finishedToday,
      totalRevenue,
    };
  }, [filteredBikes, todayStr]);

  const toggleSort = (field: typeof sortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'entryIso' ? 'desc' : 'asc');
    }
  };

  const renderSortIcon = (field: typeof sortField) => {
    if (sortField !== field) return <ArrowUpDown className="w-3 h-3 opacity-40 inline ml-1" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-purple-700 inline ml-1" />
    ) : (
      <ArrowDown className="w-3 h-3 text-purple-700 inline ml-1" />
    );
  };

  const handleCheckoutBike = async (bike: BikeRecord) => {
    if (!window.confirm(`Finalizar e registrar a saída da bicicleta ${bike.serialNumber} (${bike.clientName})?`)) return;
    const res = await fetch(`${apiPrefix}/bikes/${bike.id}/checkout`, {
      method: 'POST',
      headers: authHeaders,
      credentials: 'include',
      body: JSON.stringify({ markPaid: true }),
    });
    if (res.ok) {
      await onRefresh();
      showMsg('ok', `Saída finalizada para ${bike.serialNumber}.`);
    } else {
      const data = (await res.json()) as { error?: string };
      showMsg('err', data.error || 'Erro ao finalizar saída.');
    }
  };

  const handleSaveEditedBike = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBike) return;
    const res = await fetch(`${apiPrefix}/bikes/${editingBike.id}`, {
      method: 'PUT',
      headers: authHeaders,
      credentials: 'include',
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
      await onRefresh();
      showMsg('ok', 'Registro atualizado com sucesso.');
    } else {
      const data = (await res.json()) as { error?: string };
      showMsg('err', data.error || 'Erro ao editar registro.');
    }
  };

  const handleDeleteBike = async (bike: BikeRecord): Promise<boolean> => {
    try {
      const res = await fetch(`${apiPrefix}/bikes/${bike.id}`, {
        method: 'DELETE',
        headers: authHeaders,
        credentials: 'include',
      });
      if (res.ok) {
        return true;
      }
      const data = (await res.json()) as { error?: string };
      showMsg('err', data.error || 'Não foi possível excluir.');
      return false;
    } catch {
      showMsg('err', 'Erro de conexão ao excluir.');
      return false;
    }
  };

  const handleDeleteAllBikes = async (): Promise<boolean> => {
    try {
      const res = await fetch(`${apiPrefix}/bikes`, {
        method: 'DELETE',
        headers: authHeaders,
        credentials: 'include',
      });
      if (res.ok) {
        const data = (await res.json()) as { deletedCount?: number };
        deletedAllCountRef.current = data.deletedCount ?? 0;
        return true;
      }
      const data = (await res.json()) as { error?: string };
      showMsg('err', data.error || 'Falha ao excluir registros.');
      return false;
    } catch {
      showMsg('err', 'Erro de conexão ao excluir registros.');
      return false;
    }
  };

  const handleExportCsv = () => {
    downloadCsvFile(
      `pedalpoint-registros-${todayStr}.csv`,
      ['Série', 'Cliente', 'Telefone', 'Modelo', 'Cor', 'Bicicletário', 'Entrada', 'Saída', 'Status', 'Pagamento', 'Valor', 'Operador'],
      filteredBikes.map((b) => [
        b.serialNumber,
        b.clientName,
        b.clientPhone,
        b.bikeModel,
        b.bikeColor,
        b.stationName || 'Principal',
        `${formatDateBR(b.entryDate)} ${b.entryTime}`,
        b.exitDate ? `${formatDateBR(b.exitDate)} ${b.exitTime}` : '',
        b.status,
        b.paymentStatus,
        (b.feeCharged || 0).toFixed(2),
        b.createdBy,
      ]),
    );
  };

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl text-xs font-bold border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Resumo no topo */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
          <div className="text-[11px] font-bold text-slate-400 uppercase">Total de Registros</div>
          <div className="text-2xl font-black text-slate-900 mt-1">{summary.total}</div>
        </div>
        <div className="bg-white rounded-2xl border border-emerald-200 shadow-sm p-4">
          <div className="text-[11px] font-bold text-emerald-600 uppercase">Guardadas Agora</div>
          <div className="text-2xl font-black text-emerald-700 mt-1">{summary.parkedNow}</div>
        </div>
        <div className="bg-white rounded-2xl border border-blue-200 shadow-sm p-4">
          <div className="text-[11px] font-bold text-blue-600 uppercase">Finalizadas Hoje</div>
          <div className="text-2xl font-black text-blue-700 mt-1">{summary.finishedToday}</div>
        </div>
        <div className="bg-white rounded-2xl border border-purple-200 shadow-sm p-4">
          <div className="text-[11px] font-bold text-purple-600 uppercase">Faturamento dos Registros</div>
          <div className="text-2xl font-black text-purple-700 mt-1">{formatCurrencyBRL(summary.totalRevenue)}</div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
              Registros de Bicicletas ({filteredBikes.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={filteredBikes.length === 0}
                className="flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-xs font-bold text-slate-700 rounded-xl cursor-pointer disabled:opacity-50"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                Exportar CSV
              </button>
              {allowDeleteAll && bikes.length > 0 && (
                <AnimatedDeleteButton
                  label={`Excluir Todos (${bikes.length})`}
                  size="md"
                  tone="solid"
                  onConfirm={handleDeleteAllBikes}
                  onSuccessAfterAnimation={async () => {
                    await onRefresh();
                    showMsg('ok', `${deletedAllCountRef.current} registro(s) excluído(s).`);
                  }}
                />
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Série, cliente, modelo, operador..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-purple-500 outline-none"
              />
            </div>

            {showStationColumn && (
              <select
                value={stationFilter}
                onChange={(e) => {
                  setStationFilter(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-purple-500"
              >
                <option value="Todas">Todos os Bicicletários</option>
                {stationOptions.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            )}

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as typeof statusFilter);
                setPage(1);
              }}
              className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-purple-500"
            >
              <option value="Todos">Todos os Status</option>
              <option value="Guardada">Guardada</option>
              <option value="Retirada">Retirada</option>
              <option value="Pendente">Pagamento Pendente</option>
            </select>

            <select
              value={dateRangeMode}
              onChange={(e) => {
                setDateRangeMode(e.target.value as typeof dateRangeMode);
                setPage(1);
              }}
              className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-purple-500"
            >
              <option value="all">Todas as Datas</option>
              <option value="today">Hoje</option>
              <option value="week">Esta Semana</option>
              <option value="month">Este Mês</option>
              <option value="custom">Personalizado</option>
            </select>
          </div>

          {dateRangeMode === 'custom' && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-bold text-slate-500">De:</span>
              <input type="date" value={customStartDate} onChange={(e) => { setCustomStartDate(e.target.value); setPage(1); }} className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg" />
              <span className="font-bold text-slate-500">Até:</span>
              <input type="date" value={customEndDate} onChange={(e) => { setCustomEndDate(e.target.value); setPage(1); }} className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg" />
            </div>
          )}
        </div>

        {pagedBikes.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-3">
            <div className="mx-auto w-16 h-16 rounded-2xl bg-purple-50 border border-purple-200 flex items-center justify-center text-purple-600">
              <Bike className="w-8 h-8" />
            </div>
            <p className="text-sm font-bold text-slate-700 max-w-md mx-auto">
              Nenhum registro encontrado. Cadastre a primeira bicicleta no Acesso do Operador.
            </p>
            <p className="text-xs text-slate-400">
              Caso tenha aplicado filtros de busca, status ou data, limpe os filtros para visualizar todos os registros.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 uppercase font-bold border-b border-slate-200">
                    <th className="py-3 px-3 cursor-pointer hover:text-purple-800" onClick={() => toggleSort('serialNumber')}>
                      Série {renderSortIcon('serialNumber')}
                    </th>
                    <th className="py-3 px-3 cursor-pointer hover:text-purple-800" onClick={() => toggleSort('clientName')}>
                      Cliente {renderSortIcon('clientName')}
                    </th>
                    <th className="py-3 px-3">Bicicleta</th>
                    {showStationColumn && <th className="py-3 px-3">Bicicletário</th>}
                    <th className="py-3 px-3 cursor-pointer hover:text-purple-800" onClick={() => toggleSort('entryIso')}>
                      Entrada / Saída {renderSortIcon('entryIso')}
                    </th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3 text-right cursor-pointer hover:text-purple-800" onClick={() => toggleSort('feeCharged')}>
                      Valor {renderSortIcon('feeCharged')}
                    </th>
                    <th className="py-3 px-3">Operador</th>
                    <th className="py-3 px-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedBikes.map((b, idx) => (
                    <tr key={b.id} className={`${idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'} hover:bg-purple-50/40 transition-colors`}>
                      <td className="py-3 px-3 font-mono font-bold text-blue-800 whitespace-nowrap">
                        {b.serialNumber}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-bold text-slate-900">{b.clientName}</div>
                        <div className="text-slate-500 font-mono text-[11px]">{b.clientPhone}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-800">{b.bikeModel}</div>
                        <div className="text-slate-500 text-[11px]">{b.bikeColor}</div>
                      </td>
                      {showStationColumn && (
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded-md bg-purple-50 text-purple-800 border border-purple-200 font-semibold text-[11px]">
                            {b.stationName || 'Principal'}
                          </span>
                        </td>
                      )}
                      <td className="py-3 px-3 tabular-nums whitespace-nowrap">
                        <div className="font-medium text-slate-800">Ent: {formatDateBR(b.entryDate)} {b.entryTime}</div>
                        {b.exitDate ? (
                          <div className="text-slate-400">Saí: {formatDateBR(b.exitDate)} {b.exitTime}</div>
                        ) : (
                          <div className="text-emerald-600 text-[11px] font-semibold">Em permanência</div>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex flex-col gap-1 items-start">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${b.status === 'Guardada' ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' : 'bg-slate-200 text-slate-700'}`}>
                            {b.status}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${b.paymentStatus === 'Pendente' ? 'bg-amber-100 text-amber-800 border border-amber-200' : 'bg-blue-50 text-blue-700'}`}>
                            {b.paymentStatus}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold tabular-nums text-slate-900">
                        {formatCurrencyBRL(b.feeCharged)}
                      </td>
                      <td className="py-3 px-3 text-[11px] text-slate-600 max-w-[140px] truncate" title={b.createdBy}>
                        {b.createdBy}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setDetailBike(b)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                            title="Ver Detalhes"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenReceipt(b)}
                            className="p-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 cursor-pointer"
                            title="Comprovante / QR Code"
                          >
                            <Receipt className="w-3.5 h-3.5" />
                          </button>
                          {b.status === 'Guardada' && (
                            <button
                              type="button"
                              onClick={() => void handleCheckoutBike(b)}
                              className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] cursor-pointer inline-flex items-center gap-1"
                              title="Finalizar / Dar Saída"
                            >
                              <LogOut className="w-3 h-3" />
                              Saída
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setEditingBike({ ...b })}
                            className="p-1.5 text-purple-700 hover:bg-purple-50 rounded-lg cursor-pointer"
                            title="Editar"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <AnimatedDeleteButton
                            label="Excluir"
                            size="xs"
                            tone="soft"
                            onConfirm={() => handleDeleteBike(b)}
                            onSuccessAfterAnimation={async () => {
                              await onRefresh();
                              showMsg('ok', `Registro ${b.serialNumber} excluído.`);
                            }}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Paginação */}
            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span>
                Mostrando {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filteredBikes.length)} de {filteredBikes.length} registros
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 font-bold disabled:opacity-40 cursor-pointer flex items-center gap-1"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Anterior
                </button>
                <span className="px-2 font-mono font-bold">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 font-bold disabled:opacity-40 cursor-pointer flex items-center gap-1"
                >
                  Próxima
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Modal Ver Detalhes */}
      {detailBike && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-gradient-to-r from-purple-900 to-indigo-800 text-white flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-widest text-purple-200">Detalhes do Registro</span>
                <h3 className="font-mono font-black text-lg">{detailBike.serialNumber}</h3>
              </div>
              <button type="button" onClick={() => setDetailBike(null)} className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              {detailBike.photoData && (
                <img
                  src={detailBike.photoData}
                  alt={detailBike.serialNumber}
                  className="w-full h-48 object-cover rounded-2xl border border-slate-200"
                />
              )}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-400 font-bold uppercase text-[10px] block">Cliente</span>
                  <span className="font-bold text-slate-900">{detailBike.clientName}</span>
                  <span className="block text-slate-500 font-mono">{detailBike.clientPhone}</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-400 font-bold uppercase text-[10px] block">Bicicleta</span>
                  <span className="font-bold text-slate-900">{detailBike.bikeModel}</span>
                  <span className="block text-slate-500">Cor: {detailBike.bikeColor}</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-400 font-bold uppercase text-[10px] block">Entrada / Saída</span>
                  <span className="font-semibold block">Ent: {formatDateBR(detailBike.entryDate)} {detailBike.entryTime}</span>
                  <span className="text-slate-500 block">Saí: {detailBike.exitDate ? `${formatDateBR(detailBike.exitDate)} ${detailBike.exitTime}` : 'Ainda guardada'}</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-400 font-bold uppercase text-[10px] block">Bicicletário & Operador</span>
                  <span className="font-bold text-purple-800 block">{detailBike.stationName || 'Principal'}</span>
                  <span className="text-slate-500 block truncate">{detailBike.createdBy}</span>
                </div>
              </div>
              {detailBike.notes && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
                  <strong>Observações:</strong> {detailBike.notes}
                </div>
              )}
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-between">
              <button
                type="button"
                onClick={() => {
                  const b = detailBike;
                  setDetailBike(null);
                  onOpenReceipt(b);
                }}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
              >
                Abrir Comprovante / QR
              </button>
              <button type="button" onClick={() => setDetailBike(null)} className="px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer">
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Editar */}
      {editingBike && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSaveEditedBike}
            className="w-full max-w-lg bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden"
          >
            <div className="px-5 py-3.5 bg-purple-900 text-white flex items-center justify-between">
              <span className="text-sm font-bold">Editar {editingBike.serialNumber}</span>
              <button type="button" onClick={() => setEditingBike(null)} className="p-1 rounded hover:bg-purple-800 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase">Cliente</label>
                  <input type="text" required value={editingBike.clientName} onChange={(e) => setEditingBike({ ...editingBike, clientName: e.target.value })} className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase">Telefone</label>
                  <input type="text" required value={editingBike.clientPhone} onChange={(e) => setEditingBike({ ...editingBike, clientPhone: e.target.value })} className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase">Modelo</label>
                  <input type="text" required value={editingBike.bikeModel} onChange={(e) => setEditingBike({ ...editingBike, bikeModel: e.target.value })} className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase">Cor</label>
                  <input type="text" required value={editingBike.bikeColor} onChange={(e) => setEditingBike({ ...editingBike, bikeColor: e.target.value })} className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase">Status</label>
                  <select
                    value={editingBike.status}
                    onChange={(e) => setEditingBike({ ...editingBike, status: e.target.value === 'Retirada' ? 'Retirada' : 'Guardada' })}
                    className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                  >
                    <option value="Guardada">Guardada</option>
                    <option value="Retirada">Retirada</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase">Valor (R$)</label>
                  <input type="number" step="0.10" value={editingBike.feeCharged} onChange={(e) => setEditingBike({ ...editingBike, feeCharged: Number(e.target.value) })} className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono" />
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-500 uppercase">Pagamento</label>
                <select
                  value={editingBike.paymentStatus}
                  onChange={(e) => setEditingBike({ ...editingBike, paymentStatus: e.target.value === 'Pendente' ? 'Pendente' : 'Pago' })}
                  className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                >
                  <option value="Pago">Pago</option>
                  <option value="Pendente">Pendente</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-500 uppercase">Observações</label>
                <textarea value={editingBike.notes} onChange={(e) => setEditingBike({ ...editingBike, notes: e.target.value })} className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg h-20" />
              </div>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button type="button" onClick={() => setEditingBike(null)} className="px-4 py-2 text-xs font-bold text-slate-600 bg-white border border-slate-300 rounded-lg cursor-pointer">
                Cancelar
              </button>
              <button type="submit" className="px-4 py-2 text-xs font-bold text-white bg-purple-700 hover:bg-purple-800 rounded-lg flex items-center gap-1.5 cursor-pointer">
                <CheckCircle2 className="w-4 h-4" />
                Salvar Alterações
              </button>
            </div>
          </form>
        </div>
      )}

    </div>
  );
}

// ─── Configurações Gerais (Tarifas, Reajuste e Capacidade) ────────────────────
export function PricingConfigTab({
  token,
  settings,
  onRefresh,
  endpoint = '/api/admin/settings',
}: {
  token: string;
  settings: PricingSettings | null;
  onRefresh: () => Promise<void>;
  endpoint?: string;
}) {
  const [form, setForm] = useState({
    baseRate: String(settings?.baseRate ?? 3),
    baseYear: String(settings?.baseYear ?? 2026),
    annualIncrement: String(settings?.annualIncrement ?? 0.5),
    adjustmentIntervalYears: String(settings?.adjustmentIntervalYears ?? 1),
    autoAdjustEnabled: settings?.autoAdjustEnabled ?? true,
    manualOverrideRate: settings?.manualOverrideRate !== null && settings?.manualOverrideRate !== undefined ? String(settings.manualOverrideRate) : '',
    maxCapacity: String(settings?.maxCapacity ?? 100),
    pendingAlertHours: String(settings?.pendingAlertHours ?? 12),
  });
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!settings) return;
    setForm({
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

  const projectionYears = useMemo(() => {
    const baseR = Number(form.baseRate) || 3;
    const baseY = Number(form.baseYear) || 2026;
    const inc = Number(form.annualIncrement) || 0.5;
    const interval = Math.max(1, Number(form.adjustmentIntervalYears) || 1);
    return Array.from({ length: 5 }, (_, idx) => {
      const yr = baseY + idx;
      const steps = form.autoAdjustEnabled ? Math.floor((yr - baseY) / interval) : 0;
      return { year: yr, rate: Number((baseR + steps * inc).toFixed(2)) };
    });
  }, [form]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const reqHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) reqHeaders.Authorization = `Bearer ${token}`;
    const res = await fetch(endpoint, {
      method: 'PUT',
      headers: reqHeaders,
      credentials: 'include',
      body: JSON.stringify({
        baseRate: Number(form.baseRate),
        baseYear: Number(form.baseYear),
        annualIncrement: Number(form.annualIncrement),
        adjustmentIntervalYears: Number(form.adjustmentIntervalYears),
        autoAdjustEnabled: form.autoAdjustEnabled,
        manualOverrideRate: form.manualOverrideRate.trim() === '' ? null : Number(form.manualOverrideRate),
        maxCapacity: Number(form.maxCapacity),
        pendingAlertHours: Number(form.pendingAlertHours),
      }),
    });
    if (res.ok) {
      await onRefresh();
      setMsg({ type: 'ok', text: 'Salvo com sucesso! Tarifas e configurações atualizadas.' });
    } else {
      const data = (await res.json()) as { error?: string };
      setMsg({ type: 'err', text: data.error || 'Erro ao salvar configurações.' });
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <form onSubmit={handleSubmit} className="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-100 shadow space-y-4">
        <h3 className="text-base font-extrabold text-slate-900">
          Configurações Gerais — Tarifas, Reajuste e Capacidade
        </h3>
        {msg && (
          <div className={`px-4 py-2.5 rounded-xl text-xs font-bold border ${msg.type === 'ok' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'}`}>
            {msg.text}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-bold text-slate-600 uppercase block mb-1">Valor Base Inicial (R$)</label>
            <input type="number" step="0.10" min="0" value={form.baseRate} onChange={(e) => setForm({ ...form, baseRate: e.target.value })} className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-xl" />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-600 uppercase block mb-1">Ano Base</label>
            <input type="number" min="2020" value={form.baseYear} onChange={(e) => setForm({ ...form, baseYear: e.target.value })} className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-xl" />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-600 uppercase block mb-1">Acréscimo no Reajuste (R$)</label>
            <input type="number" step="0.10" min="0" value={form.annualIncrement} onChange={(e) => setForm({ ...form, annualIncrement: e.target.value })} className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-xl" />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-600 uppercase block mb-1">Intervalo de Reajuste (Anos)</label>
            <input type="number" min="1" value={form.adjustmentIntervalYears} onChange={(e) => setForm({ ...form, adjustmentIntervalYears: e.target.value })} className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-xl" />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-600 uppercase block mb-1">Valor Manual Atual (Opcional)</label>
            <input type="number" step="0.10" min="0" placeholder="Vazio = automático" value={form.manualOverrideRate} onChange={(e) => setForm({ ...form, manualOverrideRate: e.target.value })} className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-xl" />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-600 uppercase block mb-1">Capacidade Máxima (Vagas)</label>
            <input type="number" min="1" value={form.maxCapacity} onChange={(e) => setForm({ ...form, maxCapacity: e.target.value })} className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-xl" />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100">
          <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 cursor-pointer">
            <input type="checkbox" checked={form.autoAdjustEnabled} onChange={(e) => setForm({ ...form, autoAdjustEnabled: e.target.checked })} className="w-4 h-4 accent-purple-700" />
            Ativar reajuste automático anual
          </label>
          <div className="flex items-center gap-2">
            <label className="text-xs font-bold text-slate-500 uppercase">Alerta Pendência (h):</label>
            <input type="number" min="1" value={form.pendingAlertHours} onChange={(e) => setForm({ ...form, pendingAlertHours: e.target.value })} className="w-20 px-2.5 py-1.5 text-sm font-mono bg-slate-50 border border-slate-300 rounded-xl" />
          </div>
        </div>
        <button type="submit" className="px-5 py-2.5 bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold rounded-xl uppercase tracking-wider flex items-center gap-2 cursor-pointer">
          <Save className="w-4 h-4" />
          Salvar Configurações
        </button>
      </form>

      <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow space-y-4">
        <h4 className="text-sm font-extrabold text-slate-900">Projeção de Reajuste</h4>
        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
          {projectionYears.map((item) => (
            <div key={item.year} className="flex items-center justify-between px-3.5 py-2.5 text-sm">
              <span className="font-mono font-bold text-slate-700">{item.year}</span>
              <span className="font-mono font-bold text-emerald-700">{formatCurrencyBRL(item.rate)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── Backup e Restauração ────────────────────────────────────────────────────
export function BackupManagementTab({
  token,
  onRefresh,
}: {
  token: string;
  onRefresh: () => Promise<void>;
}) {
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleDownloadBackup = async () => {
    const res = await fetch('/api/admin/backup', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    });
    if (!res.ok) {
      setMsg({ type: 'err', text: 'Falha ao gerar backup.' });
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
    setMsg({ type: 'ok', text: 'Backup exportado com sucesso!' });
  };

  const handleRestoreBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const reqHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) reqHeaders.Authorization = `Bearer ${token}`;
      const res = await fetch('/api/admin/restore', {
        method: 'POST',
        headers: reqHeaders,
        credentials: 'include',
        body: JSON.stringify(parsed),
      });
      const data = (await res.json()) as { restoredBikes?: number; error?: string };
      if (res.ok) {
        await onRefresh();
        setMsg({ type: 'ok', text: `Backup restaurado (${data.restoredBikes ?? 0} registros de bicicletas).` });
      } else {
        setMsg({ type: 'err', text: data.error || 'Erro ao restaurar backup.' });
      }
    } catch {
      setMsg({ type: 'err', text: 'Arquivo JSON inválido.' });
    }
    e.target.value = '';
  };

  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Database className="w-5 h-5 text-purple-700" />
            Backup e Restauração Completa do Banco de Dados
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            Exporte ou restaure todos os cadastros de bicicletas, usuários, configurações e logs em JSON.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button type="button" onClick={() => void handleDownloadBackup()} className="flex items-center gap-1.5 px-4 py-2.5 bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold rounded-xl cursor-pointer">
            <Download className="w-4 h-4" />
            Exportar Backup JSON
          </button>
          <label className="flex items-center gap-1.5 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl cursor-pointer">
            <Upload className="w-4 h-4" />
            Restaurar Backup
            <input type="file" accept="application/json" onChange={handleRestoreBackup} className="hidden" />
          </label>
        </div>
      </div>
      {msg && (
        <div className={`px-4 py-2.5 rounded-xl text-xs font-bold border ${msg.type === 'ok' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'}`}>
          {msg.text}
        </div>
      )}
    </div>
  );
}

// ─── Segurança 2FA (TOTP) e Controle de Sessões Ativas ───────────────────────
export function Security2FATab({ token }: { token: string }) {
  const [status, setStatus] = useState<{ totpEnabled: boolean; totpVerifiedAt: string | null; username: string } | null>(null);
  const [sessions, setSessions] = useState<ActiveSessionInfo[]>([]);
  const [loading, setLoading] = useState(true);

  const [currentPassword, setCurrentPassword] = useState('');
  const [currentCode, setCurrentCode] = useState('');
  const [reconfigData, setReconfigData] = useState<{
    challengeId: string;
    qrCodeDataUrl: string;
    manualKey: string;
  } | null>(null);
  const [newCode, setNewCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const headers = useMemo<Record<string, string>>(
    () =>
      token
        ? { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
        : { 'Content-Type': 'application/json' },
    [token],
  );

  const loadSecurity = useCallback(async () => {
    try {
      const [stRes, sessRes] = await Promise.all([
        fetch('/api/owner/totp/status', { headers, credentials: 'include' }),
        fetch('/api/owner/sessions', { headers, credentials: 'include' }),
      ]);
      if (stRes.ok) setStatus(await stRes.json());
      if (sessRes.ok) setSessions(await sessRes.json());
    } finally {
      setLoading(false);
    }
  }, [headers]);

  useEffect(() => {
    void loadSecurity();
  }, [loadSecurity]);

  const handleInitReconfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const res = await fetch('/api/owner/totp/reconfigure-init', {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify({
        currentPassword,
        currentCode: currentCode.replace(/\D/g, ''),
      }),
    });
    const data = (await res.json()) as {
      challengeId?: string;
      qrCodeDataUrl?: string;
      manualKey?: string;
      error?: string;
    };
    if (!res.ok || !data.challengeId || !data.qrCodeDataUrl || !data.manualKey) {
      setMsg({ type: 'err', text: data.error || 'Falha ao iniciar reconfiguração 2FA.' });
      return;
    }
    setCurrentPassword('');
    setCurrentCode('');
    setReconfigData({
      challengeId: data.challengeId,
      qrCodeDataUrl: data.qrCodeDataUrl,
      manualKey: data.manualKey,
    });
  };

  const handleConfirmReconfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reconfigData) return;
    setMsg(null);
    const res = await fetch('/api/owner/totp/reconfigure-confirm', {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify({
        challengeId: reconfigData.challengeId,
        code: newCode.replace(/\D/g, ''),
      }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setMsg({ type: 'err', text: data.error || 'Código do novo autenticador inválido.' });
      return;
    }
    setReconfigData(null);
    setNewCode('');
    await loadSecurity();
    setMsg({ type: 'ok', text: 'Aplicativo autenticador atualizado com sucesso!' });
  };

  const handleRevokeSession = async (id: string) => {
    const res = await fetch(`/api/owner/sessions/${id}/revoke`, {
      method: 'POST',
      headers,
      credentials: 'include',
    });
    if (res.ok) {
      await loadSecurity();
      setMsg({ type: 'ok', text: 'Sessão encerrada com sucesso.' });
    }
  };

  if (loading) return <div className="py-10 text-center text-slate-400">Carregando segurança...</div>;

  return (
    <div className="space-y-6">
      {msg && (
        <div className={`px-4 py-3 rounded-xl text-xs font-bold border ${msg.type === 'ok' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'}`}>
          {msg.text}
        </div>
      )}

      {/* Bloco 2FA */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-extrabold text-slate-900 text-base">
                Autenticação em Duas Etapas (TOTP — Google / Microsoft Authenticator)
              </h3>
              <p className="text-xs text-slate-500">
                Conta protegida: <strong>@{status?.username}</strong>
                {status?.totpVerifiedAt && ` · Vinculado em ${new Date(status.totpVerifiedAt).toLocaleString('pt-BR')}`}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-800">
            <span className="w-2 h-2 rounded-full bg-emerald-600" />
            {status?.totpEnabled ? '2FA Obrigatório Ativo' : 'Pendente'}
          </span>
        </div>

        {!reconfigData ? (
          <form onSubmit={handleInitReconfig} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
              <KeyRound className="w-4 h-4 text-purple-700" />
              Reconfigurar / Trocar Dispositivo Autenticador
            </div>
            <p className="text-xs text-slate-500">
              Para gerar um novo QR Code e substituir o autenticador vinculado, confirme sua senha do proprietário e o código de 6 dígitos atual.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Senha atual do proprietário"
                className="px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm"
              />
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={currentCode}
                onChange={(e) => setCurrentCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Código 6 dígitos atual"
                className="px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-mono tracking-widest"
              />
            </div>
            <button type="submit" className="px-4 py-2.5 bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold rounded-xl cursor-pointer inline-flex items-center gap-2">
              <Lock className="w-3.5 h-3.5" />
              Gerar Novo QR Code 2FA
            </button>
          </form>
        ) : (
          <form onSubmit={handleConfirmReconfig} className="p-5 rounded-xl bg-purple-50 border border-purple-200 space-y-4">
            <div className="flex flex-col sm:flex-row items-center gap-4">
              <img src={reconfigData.qrCodeDataUrl} alt="Novo QR Code 2FA" className="w-36 h-36 rounded-xl bg-white border border-slate-300 p-1.5" />
              <div className="space-y-2 text-xs text-slate-700">
                <p className="font-bold text-slate-900">Escaneie este novo QR Code no aplicativo autenticador:</p>
                <div className="flex items-center gap-2 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5">
                  <code className="font-mono font-bold text-purple-800 select-all">{reconfigData.manualKey}</code>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(reconfigData.manualKey);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    }}
                    className="p-1 text-slate-500 hover:text-purple-700 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Digite o novo código de 6 dígitos"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl font-mono text-sm font-bold tracking-widest"
                />
                <div className="flex items-center gap-2">
                  <button type="submit" className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl cursor-pointer inline-flex items-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5" />
                    Confirmar Novo Autenticador
                  </button>
                  <button type="button" onClick={() => setReconfigData(null)} className="px-4 py-2 bg-white border border-slate-300 text-slate-600 text-xs font-bold rounded-xl cursor-pointer">
                    Cancelar
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}
      </div>

      {/* Sessões Ativas */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow overflow-hidden">
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
          <div className="font-bold text-slate-800 text-sm flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-purple-700" />
            Sessões Ativas no Sistema ({sessions.length})
          </div>
          <button type="button" onClick={() => void loadSecurity()} className="text-xs text-purple-700 font-bold flex items-center gap-1 cursor-pointer">
            <RefreshCw className="w-3.5 h-3.5" />
            Atualizar
          </button>
        </div>
        <div className="divide-y divide-slate-100">
          {sessions.map((s) => (
            <div key={s.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-white ${s.scope === 'owner' ? 'bg-purple-700' : 'bg-emerald-600'}`}>
                  {s.scope === 'owner' ? <ShieldCheck className="w-5 h-5" /> : <Monitor className="w-5 h-5" />}
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-slate-800 text-sm">{s.fullName}</span>
                    <span className="font-mono text-xs text-slate-400">@{s.username}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${s.scope === 'owner' ? 'bg-purple-100 text-purple-800' : 'bg-emerald-100 text-emerald-800'}`}>
                      {s.scope === 'owner' ? 'Proprietário (2FA)' : 'Operador'}
                    </span>
                    {s.isCurrent && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">
                        Sessão Atual
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    IP: {s.ip} · Criada em {new Date(s.createdAt).toLocaleString('pt-BR')} · Expira em {new Date(s.expiresAt).toLocaleString('pt-BR')}
                  </div>
                </div>
              </div>
              {!s.isCurrent && (
                <button
                  type="button"
                  onClick={() => void handleRevokeSession(s.id)}
                  className="px-3 py-1.5 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-700 text-xs font-bold cursor-pointer"
                >
                  Revogar Sessão
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
