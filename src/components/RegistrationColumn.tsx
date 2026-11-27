import React from 'react';
import { FileText, LogOut, PlusCircle, RotateCcw } from 'lucide-react';
import type { BikeRecord, PaymentStatus } from '../types';
import { formatCurrencyBRL, formatPhoneBR } from '../lib/formatters';
import { useKeyShortcut } from '../hooks/useKeyShortcut';

export interface RegistrationFormState {
  clientName: string;
  clientPhone: string;
  bikeModel: string;
  bikeColor: string;
  notes: string;
  paymentStatus: PaymentStatus;
}

interface RegistrationColumnProps {
  form: RegistrationFormState;
  onChange: (next: RegistrationFormState) => void;
  currentRate: number;
  selectedBike: BikeRecord | null;
  capturedPhoto: string | null;
  onRegisterEntry: () => void;
  onRegisterExit: () => void;
  onClearForm: () => void;
  onOpenReceipt: (bike: BikeRecord) => void;
  isSubmitting: boolean;
  errorMsg: string | null;
  shortcutsDisabled?: boolean;
}

export const RegistrationColumn: React.FC<RegistrationColumnProps> = ({
  form,
  onChange,
  currentRate,
  selectedBike,
  capturedPhoto,
  onRegisterEntry,
  onRegisterExit,
  onClearForm,
  onOpenReceipt,
  isSubmitting,
  errorMsg,
  shortcutsDisabled = false,
}) => {
  const canCheckout = Boolean(selectedBike && selectedBike.status === 'Guardada');

  useKeyShortcut('F3', onRegisterEntry, isSubmitting || shortcutsDisabled);

  return (
    <section className="lg:col-span-3 flex flex-col bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden min-h-[420px] lg:min-h-0">
      <div className="px-4 py-3 bg-blue-50 border-b border-blue-100 flex items-center justify-between gap-2">
        <h2 className="text-xs font-bold text-blue-900 uppercase tracking-wider">
          Ficha de Cadastro
        </h2>
        <span className="text-xs font-mono font-bold text-emerald-700 tabular-nums">
          {formatCurrencyBRL(currentRate)}
        </span>
      </div>

      <div className="p-4 flex flex-col gap-2.5 flex-1 overflow-y-auto">
        {selectedBike && (
          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-mono font-bold text-blue-700 truncate">
                Selecionada: {selectedBike.serialNumber}
              </p>
              <p className="text-[11px] text-slate-600 truncate">
                Status: <strong>{selectedBike.status}</strong> · {selectedBike.paymentStatus}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenReceipt(selectedBike)}
              className="flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 rounded-md text-[11px] font-bold text-slate-700 shrink-0 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-blue-700" />
              Comprovante
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
            {errorMsg}
          </div>
        )}

        <div>
          <label className="text-[11px] font-bold text-slate-500 uppercase ml-0.5 mb-1 block">
            Nome do Cliente
          </label>
          <input
            type="text"
            value={form.clientName}
            onChange={(e) => onChange({ ...form, clientName: e.target.value })}
            placeholder="Ex: Carlos Eduardo Santos (opcional)"
            className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none"
          />
        </div>

        <div>
          <label className="text-[11px] font-bold text-slate-500 uppercase ml-0.5 mb-1 block">
            Telefone
          </label>
          <input
            type="tel"
            value={form.clientPhone}
            onChange={(e) => onChange({ ...form, clientPhone: formatPhoneBR(e.target.value) })}
            placeholder="(11) 99999-9999 (opcional)"
            className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase ml-0.5 mb-1 block">
              Modelo
            </label>
            <input
              type="text"
              value={form.bikeModel}
              onChange={(e) => onChange({ ...form, bikeModel: e.target.value })}
              placeholder="Ex: Caloi (opcional)"
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase ml-0.5 mb-1 block">
              Cor
            </label>
            <input
              type="text"
              value={form.bikeColor}
              onChange={(e) => onChange({ ...form, bikeColor: e.target.value })}
              placeholder="Ex: Azul (opcional)"
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none"
            />
          </div>
        </div>

        <div>
          <label className="text-[11px] font-bold text-slate-500 uppercase ml-0.5 mb-1 block">
            Pagamento
          </label>
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg">
            {(['Pago', 'Pendente'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => onChange({ ...form, paymentStatus: status })}
                className={`py-1.5 text-xs font-bold rounded-md transition-colors cursor-pointer ${
                  form.paymentStatus === status
                    ? status === 'Pago'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-amber-500 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {status === 'Pago' ? 'Pago na Entrada' : 'Pendente'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 min-h-[72px]">
          <label className="text-[11px] font-bold text-slate-500 uppercase ml-0.5 mb-1 block">
            Observações
          </label>
          <textarea
            value={form.notes}
            onChange={(e) => onChange({ ...form, notes: e.target.value })}
            placeholder="Capacete, cadeado, detalhes da bicicleta..."
            className="w-full h-20 px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none resize-none"
          />
        </div>

        <div className="mt-auto pt-2 flex flex-col gap-2">
          <div className="bg-slate-100 px-3 py-2 rounded-lg border border-dashed border-slate-300 flex items-center justify-between text-[11px] text-slate-600">
            <span>{capturedPhoto ? 'Foto vinculada pronta' : 'Sem foto capturada'}</span>
            <span className="font-mono font-bold text-blue-800">{formatCurrencyBRL(currentRate)}</span>
          </div>

          <button
            type="button"
            onClick={onRegisterEntry}
            disabled={isSubmitting}
            title="Registrar Entrada como Pago (Atalho: F3)"
            aria-keyshortcuts="F3"
            className="w-full py-2.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-bold rounded-lg uppercase tracking-wider shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            <span>{isSubmitting ? 'Salvando...' : 'Registrar Entrada'}</span>
            <kbd className="px-1.5 py-0.5 text-[10px] font-mono font-bold bg-blue-900/80 border border-blue-400/50 rounded text-blue-100">
              F3
            </kbd>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onRegisterExit}
              disabled={!canCheckout || isSubmitting}
              className={`py-2 text-xs font-bold rounded-lg uppercase transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                canCheckout
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed'
              }`}
            >
              <LogOut className="w-3.5 h-3.5" />
              Registrar Saída
            </button>
            <button
              type="button"
              onClick={onClearForm}
              className="py-2 bg-white border border-slate-300 text-slate-600 hover:bg-slate-50 text-xs font-bold rounded-lg uppercase transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Limpar
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
