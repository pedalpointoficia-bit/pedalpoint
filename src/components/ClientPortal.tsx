import React, { useEffect, useState } from 'react';
import type { BikeRecord } from '../types';
import { formatCurrencyBRL, getParkedHours } from '../lib/formatters';

interface ClientPortalProps {
  clientPhone: string;
  clientName: string;
  onBack: () => void;
}

function StatusBadge({ status, payment }: { status: string; payment: string }) {
  if (status === 'Guardada' && payment === 'Pendente')
    return <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-800 text-xs font-bold px-3 py-1 rounded-full">⏳ Guardada · Pendente</span>;
  if (status === 'Guardada' && payment === 'Pago')
    return <span className="inline-flex items-center gap-1 bg-green-100 text-green-800 text-xs font-bold px-3 py-1 rounded-full">✅ Guardada · Pago</span>;
  if (status === 'Retirada')
    return <span className="inline-flex items-center gap-1 bg-slate-100 text-slate-600 text-xs font-bold px-3 py-1 rounded-full">🏁 Retirada</span>;
  return null;
}

interface BikeCardProps { bike: BikeRecord }

const BikeCard: React.FC<BikeCardProps> = ({ bike }) => {
  const hours = bike.exitIso
    ? (new Date(bike.exitIso).getTime() - new Date(bike.entryIso).getTime()) / 3600000
    : getParkedHours(bike.entryIso);
  const isGuarded = bike.status === 'Guardada';

  return (
    <div className="bg-white rounded-2xl shadow-md border border-slate-100 overflow-hidden transition-all hover:shadow-lg">
      {/* Faixa colorida */}
      <div className={`h-1.5 w-full ${isGuarded ? (bike.paymentStatus === 'Pago' ? 'bg-green-500' : 'bg-amber-400') : 'bg-slate-300'}`} />

      <div className="p-5">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <div className="text-blue-600 font-mono font-bold text-lg">{bike.serialNumber}</div>
            <div className="text-slate-500 text-xs mt-0.5">
              {new Date(bike.entryIso).toLocaleString('pt-BR')}
            </div>
          </div>
          <StatusBadge status={bike.status} payment={bike.paymentStatus} />
        </div>

        <div className="grid grid-cols-2 gap-3 text-sm mb-4">
          <div className="bg-slate-50 rounded-xl p-3">
            <div className="text-slate-400 text-xs uppercase tracking-wide mb-1">Modelo</div>
            <div className="font-semibold text-slate-700">{bike.bikeModel}</div>
          </div>
          <div className="bg-slate-50 rounded-xl p-3">
            <div className="text-slate-400 text-xs uppercase tracking-wide mb-1">Cor</div>
            <div className="font-semibold text-slate-700">{bike.bikeColor}</div>
          </div>
          <div className="bg-slate-50 rounded-xl p-3">
            <div className="text-slate-400 text-xs uppercase tracking-wide mb-1">Tempo</div>
            <div className="font-semibold text-slate-700">{Math.round(hours)}h{Math.round((hours % 1) * 60)}min</div>
          </div>
          <div className="bg-slate-50 rounded-xl p-3">
            <div className="text-slate-400 text-xs uppercase tracking-wide mb-1">Valor</div>
            <div className="font-semibold text-slate-700">{formatCurrencyBRL(bike.feeCharged)}</div>
          </div>
        </div>

        {bike.notes && (
          <div className="bg-blue-50 rounded-xl p-3 text-xs text-blue-700">
            📝 {bike.notes}
          </div>
        )}

        {isGuarded && bike.paymentStatus === 'Pendente' && (
          <div className="mt-3 bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-700">
            ⚠️ Pagamento pendente. Por favor, efetue o pagamento na retirada.
          </div>
        )}

        {!isGuarded && bike.exitIso && (
          <div className="mt-3 bg-slate-50 rounded-xl p-3 text-xs text-slate-500">
            🏁 Retirada em: {new Date(bike.exitIso).toLocaleString('pt-BR')}
          </div>
        )}
      </div>
    </div>
  );
}

export function ClientPortal({ clientPhone, clientName, onBack }: ClientPortalProps) {
  const [bikes, setBikes] = useState<BikeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'active' | 'exited'>('active');

  useEffect(() => {
    setLoading(true);
    fetch('/api/bikes')
      .then((r) => r.json())
      .then((data: BikeRecord[]) => {
        const digits = clientPhone.replace(/\D/g, '');
        const mine = data.filter((b) => {
          const bDigits = b.clientPhone.replace(/\D/g, '');
          return bDigits === digits || b.clientName.toLowerCase().includes(clientName.toLowerCase());
        });
        setBikes(mine);
      })
      .catch(() => setBikes([]))
      .finally(() => setLoading(false));
  }, [clientPhone, clientName]);

  const filtered = bikes.filter((b) => {
    if (filter === 'active') return b.status === 'Guardada';
    if (filter === 'exited') return b.status === 'Retirada';
    return true;
  });

  const active = bikes.filter((b) => b.status === 'Guardada');
  const pending = active.filter((b) => b.paymentStatus === 'Pendente');

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-900 via-blue-800 to-indigo-900">
      {/* Header */}
      <div className="bg-white/10 backdrop-blur border-b border-white/20 px-4 py-4">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2 mb-0.5">
              <span className="text-2xl">🚴</span>
              <span className="text-white font-black text-xl">PedalPoint</span>
            </div>
            <div className="text-blue-200 text-sm">Olá, <strong>{clientName}</strong>! · {clientPhone}</div>
          </div>
          <button
            onClick={onBack}
            className="bg-white/10 hover:bg-white/20 text-white rounded-xl px-4 py-2 text-sm transition-all"
          >
            ← Sair
          </button>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-6">
        {/* Cards de resumo */}
        <div className="grid grid-cols-3 gap-3 mb-6">
          {[
            { label: 'Guardadas', value: active.length, icon: '🔒', color: 'from-green-500 to-green-600' },
            { label: 'Pendentes', value: pending.length, icon: '⏳', color: 'from-amber-500 to-amber-600' },
            { label: 'Total', value: bikes.length, icon: '📋', color: 'from-blue-500 to-blue-600' },
          ].map((s) => (
            <div key={s.label} className={`bg-gradient-to-br ${s.color} rounded-2xl p-4 text-white shadow-lg`}>
              <div className="text-2xl mb-1">{s.icon}</div>
              <div className="text-3xl font-black">{s.value}</div>
              <div className="text-xs opacity-80">{s.label}</div>
            </div>
          ))}
        </div>

        {/* Filtros */}
        <div className="flex gap-2 mb-5">
          {(['active', 'all', 'exited'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`flex-1 py-2 rounded-xl text-sm font-semibold transition-all ${
                filter === f
                  ? 'bg-white text-blue-900 shadow'
                  : 'bg-white/10 text-blue-200 hover:bg-white/20'
              }`}
            >
              {f === 'active' ? '🔒 Ativas' : f === 'all' ? '📋 Todas' : '🏁 Retiradas'}
            </button>
          ))}
        </div>

        {/* Lista */}
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 text-blue-200">
            <svg className="animate-spin w-10 h-10 mb-4" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
            </svg>
            <p>Buscando suas bicicletas...</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-20">
            <div className="text-6xl mb-4">🚲</div>
            <p className="text-white font-semibold text-xl mb-2">Nenhuma bicicleta encontrada</p>
            <p className="text-blue-300 text-sm">
              {bikes.length === 0
                ? 'Nenhum registro com seu telefone ou nome.'
                : 'Nenhum registro nesta categoria.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filtered.map((bike) => (
              <BikeCard key={bike.id} bike={bike} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
