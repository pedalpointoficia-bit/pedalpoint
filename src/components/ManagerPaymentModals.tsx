import React, { useEffect, useState } from 'react';
import { Check, CheckCircle2, Copy, CreditCard, ExternalLink, History, MessageCircle, X } from 'lucide-react';
import type { ManagerAccountRecord, PaymentMethod } from '../types';
import { getBillingStatusBadgeClass } from '../lib/billing';
import { formatCurrencyBRL, formatDateBR, getTodayYMD } from '../lib/formatters';

export const OwnerRecordPaymentModal: React.FC<{
  open: boolean;
  managers: ManagerAccountRecord[];
  initialManagerId?: string | null;
  token: string;
  onClose: () => void;
  onSuccess: (msg: string) => Promise<void> | void;
}> = ({ open, managers, initialManagerId, token, onClose, onSuccess }) => {
  const [selectedManagerId, setSelectedManagerId] = useState(initialManagerId || '');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('Pix');
  const [paidDate, setPaidDate] = useState(getTodayYMD());
  const [advanceMonths, setAdvanceMonths] = useState('1');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const id = initialManagerId || managers[0]?.id || '';
    setSelectedManagerId(id);
    const mgr = managers.find((m) => m.id === id);
    setAmount(mgr ? mgr.monthlyFee.toFixed(2) : '99.90');
    setMethod('Pix');
    setPaidDate(getTodayYMD());
    setAdvanceMonths('1');
    setNotes('');
    setError('');
  }, [open, initialManagerId, managers]);

  if (!open) return null;

  const selectedManager = managers.find((m) => m.id === selectedManagerId) || null;

  const handleManagerChange = (newId: string) => {
    setSelectedManagerId(newId);
    const mgr = managers.find((m) => m.id === newId);
    if (mgr) setAmount(mgr.monthlyFee.toFixed(2));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedManagerId) {
      setError('Selecione um gestor / bicicletário.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`/api/owner/managers/${selectedManagerId}/pay`, {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          amount: Number(amount),
          paymentMethod: method,
          paidDate,
          advanceMonths: Number(advanceMonths) || 1,
          notes,
        }),
      });
      const data = (await res.json()) as { error?: string; manager?: ManagerAccountRecord };
      if (!res.ok) {
        setError(data.error || 'Erro ao registrar pagamento.');
        return;
      }
      await onSuccess(
        `Pagamento de ${formatCurrencyBRL(Number(amount))} confirmado para ${selectedManager?.stationName || 'Gestor'}! Próximo vencimento: ${formatDateBR(data.manager?.nextDueDate)}.`,
      );
      onClose();
    } catch {
      setError('Falha de conexão ao registrar pagamento.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden"
      >
        <div className="px-6 py-4 bg-gradient-to-r from-purple-900 to-indigo-800 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <CreditCard className="w-5 h-5 text-emerald-300" />
            <h3 className="font-black text-base">Registrar Pagamento da Mensalidade</h3>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-white/15 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-sm">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Gestor / Bicicletário *</label>
            <select
              value={selectedManagerId}
              onChange={(e) => handleManagerChange(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-semibold"
              required
            >
              {managers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.stationName} — {m.managerName} ({m.status})
                </option>
              ))}
            </select>
          </div>

          {selectedManager && (
            <div className="p-3 rounded-xl bg-purple-50 border border-purple-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span>
                Vencimento atual: <strong>{formatDateBR(selectedManager.nextDueDate)}</strong>
              </span>
              <span className={`px-2 py-0.5 rounded-full font-bold ${getBillingStatusBadgeClass(selectedManager.status)}`}>
                {selectedManager.status}
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Valor Recebido (R$) *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Forma de Pagamento *</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-semibold"
              >
                <option value="Pix">Pix</option>
                <option value="Dinheiro">Dinheiro</option>
                <option value="Cartão">Cartão</option>
                <option value="Transferência">Transferência</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Data do Pagamento</label>
              <input
                type="date"
                required
                value={paidDate}
                onChange={(e) => setPaidDate(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Meses Quitados</label>
              <select
                value={advanceMonths}
                onChange={(e) => setAdvanceMonths(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-semibold"
              >
                <option value="1">1 mês (Mensal)</option>
                <option value="3">3 meses (Trimestral)</option>
                <option value="6">6 meses (Semestral)</option>
                <option value="12">12 meses (Anual)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Observações (Opcional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: Comprovante Pix recebido no WhatsApp"
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl"
            />
          </div>
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <CheckCircle2 className="w-4 h-4" />
            {submitting ? 'Confirmando...' : 'Confirmar Pagamento'}
          </button>
        </div>
      </form>
    </div>
  );
};

export const ManagerPaymentHistoryModal: React.FC<{
  manager: ManagerAccountRecord | null;
  onClose: () => void;
  onQuickPay?: (managerId: string) => void;
}> = ({ manager, onClose, onQuickPay }) => {
  if (!manager) return null;
  const totalPaid = manager.payments.reduce((s, p) => s + (p.amount || 0), 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-6 py-4 bg-gradient-to-r from-purple-900 to-indigo-800 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <History className="w-5 h-5 text-purple-200" />
            <div>
              <h3 className="font-black text-base">Histórico de Pagamentos — {manager.stationName}</h3>
              <p className="text-xs text-purple-200">Gestor: {manager.managerName} · {manager.whatsapp || manager.email || 'Sem contato'}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-slate-400 font-bold uppercase text-[10px]">Plano / Valor</div>
              <div className="font-black text-slate-800 mt-0.5">{manager.plan} · {formatCurrencyBRL(manager.monthlyFee)}</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-slate-400 font-bold uppercase text-[10px]">Próx. Vencimento</div>
              <div className="font-extrabold text-slate-800 mt-0.5">{formatDateBR(manager.nextDueDate)}</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-slate-400 font-bold uppercase text-[10px]">Status</div>
              <span className={`inline-block mt-1 px-2 py-0.5 rounded-full font-bold text-[11px] ${getBillingStatusBadgeClass(manager.status)}`}>
                {manager.status}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="text-emerald-600 font-bold uppercase text-[10px]">Total Recebido</div>
              <div className="font-black text-emerald-700 text-sm mt-0.5">{formatCurrencyBRL(totalPaid)}</div>
            </div>
          </div>

          <div className="border border-slate-200 rounded-2xl overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-600 uppercase font-bold border-b border-slate-200">
                  <th className="py-2.5 px-3">Data Pagto</th>
                  <th className="py-2.5 px-3">Referência</th>
                  <th className="py-2.5 px-3">Método</th>
                  <th className="py-2.5 px-3">Obs.</th>
                  <th className="py-2.5 px-3 text-right">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {manager.payments.map((p, idx) => (
                  <tr key={p.id} className={idx % 2 === 1 ? 'bg-slate-50/70' : ''}>
                    <td className="py-2.5 px-3 font-mono">{formatDateBR(p.paidDate)}</td>
                    <td className="py-2.5 px-3 font-semibold">{p.referenceMonth}</td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-bold">{p.paymentMethod}</span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-500">{p.notes || '-'}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700">{formatCurrencyBRL(p.amount)}</td>
                  </tr>
                ))}
                {manager.payments.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      Nenhum pagamento registrado para este gestor ainda.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-between items-center">
          {onQuickPay ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onQuickPay(manager.id);
              }}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              Registrar Pagamento
            </button>
          ) : (
            <div />
          )}
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer">
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};

export const ReminderModal: React.FC<{
  data: { manager: ManagerAccountRecord; message: string; whatsappUrl: string | null } | null;
  onClose: () => void;
}> = ({ data, onClose }) => {
  const [copied, setCopied] = useState(false);
  if (!data) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 bg-gradient-to-r from-amber-600 to-orange-600 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MessageCircle className="w-5 h-5" />
            <h3 className="font-black text-base">Lembrete de Cobrança Registrado</h3>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-white/15 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-xs text-slate-600">
            O envio do lembrete para <strong>{data.manager.managerName}</strong> ({data.manager.stationName}) foi registrado no log de auditoria. Copie a mensagem ou abra direto no WhatsApp:
          </p>
          <textarea
            readOnly
            value={data.message}
            rows={4}
            className="w-full p-3 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-800 leading-relaxed"
          />
          <div className="flex flex-wrap gap-2 justify-end">
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(data.message);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copiado!' : 'Copiar Mensagem'}
            </button>
            {data.whatsappUrl && (
              <a
                href={data.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <MessageCircle className="w-4 h-4" />
                Abrir no WhatsApp
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
