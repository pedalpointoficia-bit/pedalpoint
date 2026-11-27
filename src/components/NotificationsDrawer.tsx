import React from 'react';
import { AlertTriangle, Bell, CheckCircle, X } from 'lucide-react';
import type { BikeRecord } from '../types';
import { formatCurrencyBRL, formatDateBR, getParkedHours } from '../lib/formatters';

interface NotificationsDrawerProps {
  open: boolean;
  onClose: () => void;
  pendingBikes: BikeRecord[];
  notificationPermission: NotificationPermission | 'unsupported';
  onRequestPermission: () => void;
  onSelectBike: (bike: BikeRecord) => void;
  onTriggerTestPush: () => void;
}

export const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({
  open,
  onClose,
  pendingBikes,
  notificationPermission,
  onRequestPermission,
  onSelectBike,
  onTriggerTestPush,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs">
      <div className="w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
        <div className="px-5 py-4 bg-blue-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Bell className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="text-sm font-bold">Notificações e Pendências</h3>
              <p className="text-[11px] text-blue-200">
                Alertas push para pagamentos pendentes
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-blue-200 hover:text-white hover:bg-blue-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Push Permission Status */}
        <div className="p-4 bg-slate-50 border-b border-slate-200 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700">
              Notificações Push do Navegador:
            </span>
            <span
              className={`text-xs font-bold ${
                notificationPermission === 'granted'
                  ? 'text-emerald-700'
                  : notificationPermission === 'denied'
                    ? 'text-rose-700'
                    : 'text-amber-700'
              }`}
            >
              {notificationPermission === 'granted'
                ? 'Ativadas'
                : notificationPermission === 'denied'
                  ? 'Bloqueadas'
                  : notificationPermission === 'unsupported'
                    ? 'Não suportado'
                    : 'Pendente'}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {notificationPermission !== 'granted' && notificationPermission !== 'unsupported' && (
              <button
                type="button"
                onClick={onRequestPermission}
                className="px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold rounded-lg cursor-pointer"
              >
                Ativar Notificações Push
              </button>
            )}
            {notificationPermission === 'granted' && (
              <button
                type="button"
                onClick={onTriggerTestPush}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg cursor-pointer"
              >
                Enviar Alerta de Pendências Agora
              </button>
            )}
          </div>
        </div>

        {/* List of Pending Payment Bikes */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Pagamentos Pendentes ({pendingBikes.length})
          </h4>

          {pendingBikes.length === 0 ? (
            <div className="py-12 text-center text-slate-500">
              <CheckCircle className="w-10 h-10 text-emerald-500 mx-auto mb-2 opacity-80" />
              <p className="text-sm font-semibold text-slate-700">Tudo em dia</p>
              <p className="text-xs text-slate-400 mt-1">
                Não há bicicletas com pagamentos pendentes no momento.
              </p>
            </div>
          ) : (
            pendingBikes.map((bike) => {
              const hours = Math.floor(getParkedHours(bike.entryIso));
              return (
                <button
                  key={bike.id}
                  type="button"
                  onClick={() => {
                    onSelectBike(bike);
                    onClose();
                  }}
                  className="w-full text-left p-3 rounded-xl bg-amber-50/70 hover:bg-amber-100/70 border border-amber-200 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-mono font-bold text-blue-800">
                      {bike.serialNumber}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      {formatCurrencyBRL(bike.feeCharged)}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900">{bike.clientName}</p>
                  <p className="text-xs text-slate-600">
                    {bike.bikeModel} · Entrada {formatDateBR(bike.entryDate)} às {bike.entryTime.slice(0, 5)}
                    {hours > 0 ? ` (${hours}h guardada)` : ''}
                  </p>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
