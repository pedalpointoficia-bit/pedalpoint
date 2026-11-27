import React from 'react';
import { Bike, Calendar, Clock, Hash, Search, XCircle } from 'lucide-react';
import type { BikeRecord } from '../types';
import { formatCurrencyBRL, formatDateBR } from '../lib/formatters';

interface BikeListColumnProps {
  bikes: BikeRecord[];
  loading: boolean;
  selectedId: string | null;
  onSelectBike: (bike: BikeRecord) => void;
  searchQuery: string;
  onSearchChange: (val: string) => void;
  serialFilter: string;
  onSerialFilterChange: (val: string) => void;
  dateFilter: string;
  onDateFilterChange: (val: string) => void;
  statusFilter: 'Todas' | 'Guardada' | 'Retirada';
  onStatusFilterChange: (val: 'Todas' | 'Guardada' | 'Retirada') => void;
  pendingAlertHours: number;
}

export const BikeListColumn: React.FC<BikeListColumnProps> = ({
  bikes,
  loading,
  selectedId,
  onSelectBike,
  searchQuery,
  onSearchChange,
  serialFilter,
  onSerialFilterChange,
  dateFilter,
  onDateFilterChange,
  statusFilter,
  onStatusFilterChange,
  pendingAlertHours,
}) => {
  const hasActiveFilters = Boolean(searchQuery || serialFilter || dateFilter || statusFilter !== 'Todas');

  const clearFilters = () => {
    onSearchChange('');
    onSerialFilterChange('');
    onDateFilterChange('');
    onStatusFilterChange('Todas');
  };

  return (
    <section className="lg:col-span-3 flex flex-col bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden min-h-[380px] lg:min-h-0">
      <div className="p-3.5 border-b border-slate-200 bg-slate-50 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold text-slate-600 uppercase tracking-wider">
            Monitoramento em Tempo Real
          </h2>
          <span className="text-xs font-mono font-semibold text-blue-700 tabular-nums">
            {bikes.length} {bikes.length === 1 ? 'registro' : 'registros'}
          </span>
        </div>

        {/* Pesquisa Instantânea */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Pesquisar cliente, modelo ou telefone..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
          />
        </div>

        {/* Filtro por Série e Data */}
        <div className="grid grid-cols-2 gap-2">
          <div className="relative">
            <Hash className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={serialFilter}
              onChange={(e) => onSerialFilterChange(e.target.value)}
              placeholder="Nº Série..."
              className="w-full pl-7 pr-2 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>
          <div className="relative">
            <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => onDateFilterChange(e.target.value)}
              aria-label="Filtrar por data"
              className="w-full pl-7 pr-1.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>
        </div>

        {/* Filtro de Status */}
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {(['Todas', 'Guardada', 'Retirada'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => onStatusFilterChange(st)}
              className={`flex-1 py-1 text-[11px] font-bold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === st
                  ? 'bg-white text-blue-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st}
            </button>
          ))}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              title="Limpar filtros"
              className="p-1 text-slate-500 hover:text-rose-600 transition-colors cursor-pointer"
            >
              <XCircle className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Lista de Bicicletas */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
        {loading ? (
          <div className="p-4 space-y-3">
            {[1, 2, 3, 4].map((idx) => (
              <div key={idx} className="animate-pulse space-y-2 py-2 border-b border-slate-100">
                <div className="flex justify-between">
                  <div className="h-3.5 w-28 bg-slate-200 rounded" />
                  <div className="h-3.5 w-16 bg-slate-200 rounded" />
                </div>
                <div className="h-4 w-40 bg-slate-200 rounded" />
                <div className="h-3 w-32 bg-slate-100 rounded" />
              </div>
            ))}
          </div>
        ) : bikes.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center p-6 h-full text-slate-500">
            <Bike className="w-10 h-10 text-slate-300 mb-2" />
            <p className="text-sm font-semibold text-slate-700">
              {hasActiveFilters ? 'Nenhuma bicicleta encontrada' : 'Nenhuma bicicleta cadastrada'}
            </p>
            <p className="text-xs text-slate-400 mt-1 max-w-[220px]">
              {hasActiveFilters
                ? 'Ajuste a pesquisa, data ou número de série para visualizar os registros.'
                : 'Capture uma foto na coluna central ou preencha a ficha ao lado para registrar uma entrada.'}
            </p>
          </div>
        ) : (
          bikes.map((bike) => {
            const isSelected = selectedId === bike.id;
            const isParked = bike.status === 'Guardada';
            const hoursParked = isParked && bike.entryIso
              ? (Date.now() - new Date(bike.entryIso).getTime()) / (1000 * 60 * 60)
              : 0;
            const isUnpaid = bike.paymentStatus === 'Pendente';
            const isLongParked = isParked && hoursParked >= pendingAlertHours;

            return (
              <button
                key={bike.id}
                type="button"
                onClick={() => onSelectBike(bike)}
                className={`w-full text-left p-3 transition-colors cursor-pointer block ${
                  isSelected
                    ? 'bg-blue-50 ring-1 ring-inset ring-blue-300'
                    : isParked
                      ? 'hover:bg-emerald-50/70 bg-white'
                      : 'bg-slate-50/70 hover:bg-slate-100/80 opacity-80'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-xs font-mono font-bold text-blue-700 tabular-nums truncate">
                    {bike.serialNumber || 'PP-SEM-SERIAL'}
                  </span>
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wide shrink-0 ${
                      isParked ? 'text-emerald-700' : 'text-slate-500'
                    }`}
                  >
                    {bike.status}
                  </span>
                </div>

                <div className="flex items-start gap-2.5">
                  {bike.photoData ? (
                    <img
                      src={bike.photoData}
                      alt={`Foto ${bike.serialNumber}`}
                      className="w-11 h-11 rounded-lg object-cover border border-slate-200 shrink-0 bg-slate-100"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0 text-slate-400">
                      <Bike className="w-5 h-5" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-800 truncate">{bike.clientName || 'Cliente'}</p>
                    <p className="text-xs text-slate-600 truncate">
                      {bike.bikeModel || 'Modelo não informado'} · {bike.bikeColor || 'Cor não informada'}
                    </p>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-1 tabular-nums">
                      <Clock className="w-3 h-3 shrink-0" />
                      <span>
                        {formatDateBR(bike.entryDate)} · {(bike.entryTime || '--:--').slice(0, 5)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-slate-600">{formatCurrencyBRL(bike.feeCharged ?? 0)}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] font-semibold">
                  {isUnpaid ? (
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">
                      Pagamento Pendente
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200">
                      Pago
                    </span>
                  )}
                  {isLongParked && !isUnpaid && (
                    <span className="text-amber-700">
                      · +{pendingAlertHours}h guardada
                    </span>
                  )}
                  {bike.pendingSync && (
                    <span className="text-blue-700">
                      · Aguardando sincronização
                    </span>
                  )}
                </div>
              </button>
            );
          })
        )}
      </div>
    </section>
  );
};
