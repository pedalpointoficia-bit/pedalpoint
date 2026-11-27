import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  MessageCircle,
  QrCode,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { ManagerBillingSummary, PaymentMethod } from '../types';
import { buildPixCopyPasteCode, formatShortDateBR, getBillingStatusBadgeClass } from '../lib/billing';
import { formatCurrencyBRL, formatDateBR } from '../lib/formatters';

interface BillingBannerProps {
  billing: ManagerBillingSummary | null | undefined;
  variant: 'manager' | 'operator';
  onOpenPayment?: () => void;
}

export const BillingBanner: React.FC<BillingBannerProps> = ({
  billing,
  variant,
  onOpenPayment,
}) => {
  if (!billing) return null;

  const dueDDMM = formatShortDateBR(billing.nextDueDate);
  const days = billing.daysUntilDue;
  const isOverdueOrBlocked = days < 0 || billing.isBlocked;
  const isWarning = !isOverdueOrBlocked && days <= 7;

  if (variant === 'operator') {
    if (isOverdueOrBlocked) {
      return (
        <div className="bg-rose-50 border-b border-rose-200 px-4 py-1.5 text-rose-900 text-xs font-semibold flex items-center justify-center gap-2 shrink-0">
          <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
          <span>
            Aviso: A mensalidade deste bicicletário está vencida (venceu em {dueDDMM}). Fale com o gestor para regularizar.
          </span>
        </div>
      );
    }

    if (isWarning) {
      const msg =
        days === 0
          ? `Aviso: A mensalidade deste bicicletário vence hoje (${dueDDMM}). Fale com o gestor para regularizar.`
          : `Aviso: A mensalidade deste bicicletário vence em ${days} dia${days === 1 ? '' : 's'} (${dueDDMM}). Fale com o gestor para regularizar.`;
      return (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-1.5 text-amber-900 text-xs font-semibold flex items-center justify-center gap-2 shrink-0">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <span>{msg}</span>
        </div>
      );
    }

    return (
      <div className="bg-emerald-50 border-b border-emerald-200 px-4 py-1 text-emerald-800 text-[11px] font-semibold flex items-center justify-center gap-2 shrink-0">
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
        <span>
          Mensalidade em dia ({billing.stationName}) · Próximo vencimento: {dueDDMM}
        </span>
      </div>
    );
  }

  // variant === 'manager'
  if (isOverdueOrBlocked) {
    return (
      <div className="bg-gradient-to-r from-rose-600 to-red-600 text-white px-4 py-3 shadow-md border-b border-rose-700">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold">
            <Ban className="w-5 h-5 shrink-0 text-rose-100" />
            <span>
              ⛔ Sua mensalidade venceu em {dueDDMM}. Regularize o pagamento quanto antes para continuar usando o sistema.
              {billing.isBlocked ? ' (Acesso bloqueado pelo administrador)' : ''}
            </span>
          </div>
          {onOpenPayment && (
            <button
              type="button"
              onClick={onOpenPayment}
              className="px-4 py-2 rounded-xl bg-white hover:bg-rose-50 text-rose-700 font-extrabold text-xs shadow-sm transition-all cursor-pointer flex items-center gap-1.5 shrink-0"
            >
              <CreditCard className="w-4 h-4" />
              Pagar Agora
            </button>
          )}
        </div>
      </div>
    );
  }

  if (isWarning) {
    const dayLabel =
      days === 0
        ? `⚠️ Sua mensalidade vence hoje (dia ${dueDDMM}). Faça o pagamento quanto antes para não perder o acesso.`
        : `⚠️ Sua mensalidade vence em ${days} dia${days === 1 ? '' : 's'} (dia ${dueDDMM}). Faça o pagamento quanto antes para não perder o acesso.`;
    return (
      <div className="bg-amber-50 text-amber-950 px-4 py-3 border-b-2 border-amber-300 shadow-xs">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold">
            <AlertTriangle className="w-5 h-5 shrink-0 text-amber-600" />
            <span>{dayLabel}</span>
          </div>
          {onOpenPayment && (
            <button
              type="button"
              onClick={onOpenPayment}
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-xs shadow-sm transition-all cursor-pointer flex items-center gap-1.5 shrink-0"
            >
              <QrCode className="w-4 h-4" />
              Ver Pagamento
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-emerald-50 text-emerald-900 px-4 py-2 border-b border-emerald-200">
      <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>✅ Mensalidade em dia. Próximo vencimento: {dueDDMM}</span>
        </div>
        {onOpenPayment && (
          <button
            type="button"
            onClick={onOpenPayment}
            className="text-emerald-700 hover:text-emerald-900 font-bold underline cursor-pointer"
          >
            Ver faturas e Pix
          </button>
        )}
      </div>
    </div>
  );
};

export const OperatorSuspendedScreen: React.FC<{
  billing: ManagerBillingSummary | null;
  operatorName: string;
  onExit: () => void;
}> = ({ billing, operatorName, onExit }) => {
  return (
    <div className="min-h-screen w-full bg-gradient-to-br from-slate-900 via-[#1a0b2e] to-rose-950 flex items-center justify-center p-6 font-sans">
      <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-rose-200 overflow-hidden">
        <div className="bg-gradient-to-r from-rose-600 to-red-700 px-6 py-5 text-white flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <div>
            <span className="text-[11px] font-black uppercase tracking-widest text-rose-200 block">
              Sistema Operacional Bloqueado
            </span>
            <h1 className="text-xl font-black tracking-tight">Acesso Suspenso</h1>
          </div>
        </div>

        <div className="p-6 sm:p-8 space-y-5 text-slate-700">
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 font-bold text-sm leading-relaxed">
            Acesso suspenso por falta de pagamento. Fale com o administrador do PedalPoint.
          </div>

          {billing && (
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500 font-semibold">Bicicletário:</span>
                <span className="font-bold text-slate-800">{billing.stationName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-semibold">Gestor Responsável:</span>
                <span className="font-bold text-slate-800">{billing.managerName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-semibold">Vencimento:</span>
                <span className="font-bold text-rose-700">{formatDateBR(billing.nextDueDate)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-semibold">Operador Conectado:</span>
                <span className="font-semibold text-slate-700">{operatorName}</span>
              </div>
            </div>
          )}

          <p className="text-xs text-slate-500 leading-relaxed">
            O cadastro de novas bicicletas permanece suspenso até que o gestor ou proprietário regularize a mensalidade do sistema.
          </p>

          <button
            type="button"
            onClick={onExit}
            className="w-full py-3.5 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm transition-colors cursor-pointer"
          >
            Sair e Voltar para Tela Inicial
          </button>
        </div>
      </div>
    </div>
  );
};

export const ManagerSelfPaymentModal: React.FC<{
  billing: ManagerBillingSummary | null;
  open: boolean;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}> = ({ billing, open, onClose, onRefresh }) => {
  const [qrUrl, setQrUrl] = useState<string>('');
  const [copiedPix, setCopiedPix] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const pixCode = billing
    ? buildPixCopyPasteCode({
        stationName: billing.stationName,
        amount: billing.monthlyFee,
        dueDate: billing.nextDueDate,
      })
    : '';

  useEffect(() => {
    if (!open || !pixCode) return;
    QRCode.toDataURL(pixCode, {
      width: 220,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then(setQrUrl)
      .catch(() => setQrUrl(''));
  }, [open, pixCode]);

  if (!open || !billing) return null;

  const whatsappText = encodeURIComponent(
    `Olá! Sou ${billing.managerName} do bicicletário "${billing.stationName}". Estou enviando o comprovante da mensalidade PedalPoint (${billing.plan}) no valor de ${formatCurrencyBRL(billing.monthlyFee)} (venc. ${formatDateBR(billing.nextDueDate)}).`,
  );

  const handleRefreshCheck = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-6 py-4 bg-gradient-to-r from-indigo-900 via-purple-900 to-indigo-800 text-white flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-widest text-purple-200">
              Cobrança PedalPoint SaaS
            </span>
            <h3 className="text-lg font-black">Mensalidade — {billing.stationName}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-white/15 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {/* Resumo da fatura */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[10px] font-bold text-slate-400 uppercase">Plano</div>
              <div className="font-extrabold text-slate-800 text-sm mt-0.5">{billing.plan}</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[10px] font-bold text-slate-400 uppercase">Valor Mensal</div>
              <div className="font-black text-purple-700 text-sm mt-0.5">{formatCurrencyBRL(billing.monthlyFee)}</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[10px] font-bold text-slate-400 uppercase">Vencimento</div>
              <div className="font-extrabold text-slate-800 text-sm mt-0.5">{formatDateBR(billing.nextDueDate)}</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[10px] font-bold text-slate-400 uppercase">Status</div>
              <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${getBillingStatusBadgeClass(billing.status)}`}>
                {billing.status}
              </span>
            </div>
          </div>

          {/* Área de Pagamento Pix */}
          <div className="p-5 rounded-2xl bg-gradient-to-br from-emerald-50/80 to-blue-50/70 border border-emerald-200 grid sm:grid-cols-2 gap-5 items-center">
            <div className="flex flex-col items-center">
              {qrUrl ? (
                <img src={qrUrl} alt="QR Code Pix PedalPoint" className="w-44 h-44 rounded-2xl bg-white p-2 border border-slate-200 shadow-xs" />
              ) : (
                <div className="w-44 h-44 rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-xs text-slate-400">
                  Gerando QR Code...
                </div>
              )}
              <span className="text-[11px] font-bold text-emerald-800 mt-2">Escaneie com o app do seu banco</span>
            </div>

            <div className="space-y-3">
              <div>
                <h4 className="font-extrabold text-slate-900 text-sm">Pague via Pix Instantâneo</h4>
                <p className="text-xs text-slate-600 mt-0.5">
                  Após o pagamento, envie o comprovante ao administrador do PedalPoint para liberação imediata no sistema.
                </p>
              </div>

              <div className="p-2.5 rounded-xl bg-white border border-slate-200 space-y-1">
                <div className="text-[10px] font-bold text-slate-400 uppercase">Chave Pix (E-mail Oficial)</div>
                <div className="flex items-center justify-between gap-2">
                  <code className="text-xs font-mono font-bold text-slate-800 truncate">pedalpoint.oficia@gmail.com</code>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText('pedalpoint.oficia@gmail.com');
                      setCopiedKey(true);
                      setTimeout(() => setCopiedKey(false), 2000);
                    }}
                    className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    {copiedKey ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    {copiedKey ? 'Copiado' : 'Copiar'}
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(pixCode);
                  setCopiedPix(true);
                  setTimeout(() => setCopiedPix(false), 2500);
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                {copiedPix ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copiedPix ? 'Código Pix Copia e Cola Copiado!' : 'Copiar Pix Copia e Cola'}
              </button>

              <a
                href={`https://wa.me/?text=${whatsappText}`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-bold flex items-center justify-center gap-2 transition-colors"
              >
                <MessageCircle className="w-4 h-4 text-emerald-600" />
                Enviar Comprovante via WhatsApp
                <ExternalLink className="w-3 h-3 text-slate-400" />
              </a>
            </div>
          </div>

          {/* Histórico recente */}
          <div className="border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-700 uppercase">Histórico de Pagamentos ({billing.payments.length})</span>
              <button
                type="button"
                onClick={() => void handleRefreshCheck()}
                className="text-xs font-bold text-purple-700 hover:text-purple-900 flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                Verificar Baixa
              </button>
            </div>
            {billing.payments.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                Nenhum pagamento confirmado ainda para este bicicletário.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto">
                {billing.payments.map((p) => (
                  <div key={p.id} className="px-4 py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold text-slate-800">
                        Ref. {p.referenceMonth} · {p.paymentMethod}
                      </div>
                      <div className="text-slate-400">
                        Pago em {formatDateBR(p.paidDate)} (venc. {formatDateBR(p.dueDateSnapshot)})
                      </div>
                    </div>
                    <span className="font-mono font-extrabold text-emerald-700">{formatCurrencyBRL(p.amount)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
