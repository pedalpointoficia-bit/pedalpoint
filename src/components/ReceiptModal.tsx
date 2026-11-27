import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Printer, Receipt, Usb, X } from 'lucide-react';
import type { BikeRecord } from '../types';
import { formatCurrencyBRL, formatDateBR } from '../lib/formatters';
import { downloadReceiptPdf } from '../lib/pdfExport';
import { printEscPosThermal } from '../lib/thermalPrinter';

interface ReceiptModalProps {
  bike: BikeRecord | null;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({ bike, onClose }) => {
  const [qrUrl, setQrUrl] = useState<string>('');
  const [thermalWidth, setThermalWidth] = useState<'standard' | 'thermal-58' | 'thermal-80'>('standard');
  const [printerFeedback, setPrinterFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!bike) return;
    let active = true;
    QRCode.toDataURL(bike.serialNumber, {
      width: 220,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {
        if (active) setQrUrl('');
      });
    return () => {
      active = false;
    };
  }, [bike]);

  if (!bike) return null;

  const handleStandardPrint = (mode: 'standard' | 'thermal-58' | 'thermal-80') => {
    setThermalWidth(mode);
    window.setTimeout(() => {
      window.print();
    }, 80);
  };

  const handleEscPosPrint = async () => {
    const res = await printEscPosThermal(bike);
    setPrinterFeedback(res.message);
  };

  const handleDownloadQr = () => {
    if (!qrUrl) return;
    const link = document.createElement('a');
    link.href = qrUrl;
    link.download = `qrcode-${bike.serialNumber}.png`;
    link.click();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs overflow-y-auto">
      <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto">
        {/* Modal Header */}
        <div className="px-5 py-3.5 bg-blue-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Receipt className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="text-sm font-bold">Comprovante PedalPoint</h3>
              <p className="text-[11px] font-mono text-blue-200">{bike.serialNumber}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-blue-200 hover:text-white hover:bg-blue-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Printable Receipt Body */}
        <div className="p-5 max-h-[68vh] overflow-y-auto bg-slate-50">
          <div
            id="pedalpoint-print-area"
            className={`bg-white border border-slate-200 rounded-xl p-5 shadow-xs mx-auto ${
              thermalWidth === 'thermal-58'
                ? 'thermal-58 max-w-[260px]'
                : thermalWidth === 'thermal-80'
                  ? 'thermal-80 max-w-[340px]'
                  : 'max-w-xl'
            }`}
          >
            {/* Brand + Serial Header */}
            <div className="flex items-center justify-between border-b border-slate-200 pb-4 mb-4 gap-4">
              <div className="flex items-center gap-3">
                <img src="/icon.svg" alt="Logo PedalPoint" className="w-11 h-11 shrink-0" />
                <div>
                  <h4 className="text-lg font-extrabold tracking-tight text-blue-900">
                    Pedal<span className="text-emerald-600">Point</span>
                  </h4>
                  <p className="text-[11px] text-slate-500 uppercase tracking-wider font-semibold">
                    Controle de Bicicletário
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-bold uppercase text-slate-400">Número de Série</p>
                <p className="text-sm font-mono font-bold text-blue-800 tabular-nums">{bike.serialNumber}</p>
                <p
                  className={`text-[10px] font-bold uppercase mt-0.5 ${
                    bike.status === 'Guardada' ? 'text-emerald-700' : 'text-slate-600'
                  }`}
                >
                  {bike.status} · {bike.paymentStatus}
                </p>
              </div>
            </div>

            {/* Info + QR Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
              <div className="sm:col-span-2 space-y-2.5 text-sm">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Cliente</span>
                  <span className="font-semibold text-slate-900">{bike.clientName}</span>
                  <span className="text-slate-500 text-xs block font-mono">{bike.clientPhone}</span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Modelo</span>
                    <span className="font-medium text-slate-800">{bike.bikeModel}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Cor</span>
                    <span className="font-medium text-slate-800">{bike.bikeColor}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 tabular-nums">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Entrada</span>
                    <span className="font-medium text-slate-800">
                      {formatDateBR(bike.entryDate)} · {bike.entryTime}
                    </span>
                  </div>
                  {bike.exitDate && bike.exitTime ? (
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Saída</span>
                      <span className="font-medium text-slate-800">
                        {formatDateBR(bike.exitDate)} · {bike.exitTime}
                      </span>
                    </div>
                  ) : (
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Valor Cobrado</span>
                      <span className="font-bold text-emerald-700 text-base">
                        {formatCurrencyBRL(bike.feeCharged)}
                      </span>
                    </div>
                  )}
                </div>

                {bike.exitDate && (
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Valor Cobrado</span>
                    <span className="font-bold text-emerald-700 text-base tabular-nums">
                      {formatCurrencyBRL(bike.feeCharged)}
                    </span>
                  </div>
                )}

                {bike.notes && (
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Observações</span>
                    <p className="text-xs text-slate-600">{bike.notes}</p>
                  </div>
                )}
              </div>

              {/* QR Code */}
              <div className="flex flex-col items-center justify-center p-3 bg-slate-50 border border-slate-200 rounded-xl">
                {qrUrl && (
                  <img
                    src={qrUrl}
                    alt={`QR Code ${bike.serialNumber}`}
                    className="w-28 h-28 object-contain"
                  />
                )}
                <span className="text-[10px] font-mono font-bold text-slate-700 mt-1.5">
                  {bike.serialNumber}
                </span>
                <button
                  type="button"
                  onClick={handleDownloadQr}
                  className="mt-1 text-[10px] text-blue-700 hover:underline font-semibold print:hidden cursor-pointer"
                >
                  Salvar QR PNG
                </button>
              </div>
            </div>

            {/* Captured Photo */}
            {bike.photoData && (
              <div className="mt-4 pt-4 border-t border-slate-200">
                <p className="text-[10px] font-bold uppercase text-slate-400 mb-2">
                  Foto Registrada na Entrada
                </p>
                <img
                  src={bike.photoData}
                  alt={`Bicicleta ${bike.serialNumber}`}
                  className="w-full max-h-48 object-cover rounded-lg border border-slate-200 bg-slate-100"
                />
              </div>
            )}

            <p className="mt-4 pt-3 border-t border-dashed border-slate-200 text-[10px] text-center text-slate-400">
              Apresente este comprovante ou QR Code na portaria para retirada rápida da bicicleta.
            </p>
          </div>

          {printerFeedback && (
            <div className="mt-3 p-2.5 rounded-lg bg-blue-50 border border-blue-200 text-xs font-medium text-blue-800 text-center">
              {printerFeedback}
            </div>
          )}
        </div>

        {/* Action Buttons Footer */}
        <div className="px-5 py-3.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleStandardPrint('standard')}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Imprimir
            </button>
            <button
              type="button"
              onClick={() => handleStandardPrint('thermal-80')}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-xs font-bold rounded-lg transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4 text-blue-700" />
              Térmica 80mm
            </button>
            <button
              type="button"
              onClick={() => handleStandardPrint('thermal-58')}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-xs font-bold rounded-lg transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4 text-emerald-700" />
              Térmica 58mm
            </button>
            <button
              type="button"
              onClick={() => void handleEscPosPrint()}
              title="Conectar diretamente à impressora térmica USB/Serial (ESC/POS)"
              className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 text-xs font-bold rounded-lg transition-colors cursor-pointer"
            >
              <Usb className="w-4 h-4" />
              ESC/POS USB
            </button>
          </div>

          <button
            type="button"
            onClick={() => void downloadReceiptPdf(bike)}
            className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg transition-colors shadow-xs cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Baixar PDF
          </button>
        </div>
      </div>
    </div>
  );
};
