import type { BikeRecord } from '../types';
import { formatCurrencyBRL, formatDateBR } from './formatters';

function buildEscPosPayload(bike: BikeRecord): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: number[] = [];

  const pushBytes = (...bytes: number[]) => chunks.push(...bytes);
  const pushText = (text: string) => {
    // Normalize accents cleanly for standard thermal printers
    const normalized = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    chunks.push(...encoder.encode(normalized));
  };

  // ESC @ (Initialize)
  pushBytes(0x1b, 0x40);
  // Center align + Bold + Double size
  pushBytes(0x1b, 0x61, 0x01);
  pushBytes(0x1b, 0x45, 0x01);
  pushBytes(0x1d, 0x21, 0x11);
  pushText('PEDALPOINT\n');
  pushBytes(0x1d, 0x21, 0x00);
  pushBytes(0x1b, 0x45, 0x00);
  pushText('SISTEMA DE BICICLETARIO\n');
  pushText('--------------------------------\n');

  // Serial bold
  pushBytes(0x1b, 0x45, 0x01);
  pushText(`${bike.serialNumber}\n`);
  pushBytes(0x1b, 0x45, 0x00);
  pushText(`STATUS: ${bike.status.toUpperCase()}\n`);
  pushText('--------------------------------\n');

  // Left align details
  pushBytes(0x1b, 0x61, 0x00);
  pushText(`Cliente: ${bike.clientName}\n`);
  pushText(`Telefone: ${bike.clientPhone}\n`);
  pushText(`Modelo: ${bike.bikeModel}\n`);
  pushText(`Cor: ${bike.bikeColor}\n`);
  pushText(`Entrada: ${formatDateBR(bike.entryDate)} ${bike.entryTime}\n`);
  if (bike.exitDate && bike.exitTime) {
    pushText(`Saida: ${formatDateBR(bike.exitDate)} ${bike.exitTime}\n`);
  }
  pushText(`Valor: ${formatCurrencyBRL(bike.feeCharged)} (${bike.paymentStatus})\n`);
  if (bike.notes) {
    pushText(`Obs: ${bike.notes}\n`);
  }
  pushText('--------------------------------\n');

  // Native ESC/POS QR Code (GS ( k)
  pushBytes(0x1b, 0x61, 0x01);
  const qrData = encoder.encode(bike.serialNumber);
  const pL = (qrData.length + 3) & 0xff;
  const pH = ((qrData.length + 3) >> 8) & 0xff;
  // Model 2
  pushBytes(0x1d, 0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00);
  // Size 6
  pushBytes(0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, 0x06);
  // Error correction L
  pushBytes(0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x45, 0x30);
  // Store data
  pushBytes(0x1d, 0x28, 0x6b, pL, pH, 0x31, 0x50, 0x30, ...qrData);
  // Print QR
  pushBytes(0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30);

  pushText('\nApresente este ticket na retirada.\n\n\n');
  // Partial paper cut (GS V 66 0)
  pushBytes(0x1d, 0x56, 0x42, 0x00);

  return new Uint8Array(chunks);
}

export async function printEscPosThermal(bike: BikeRecord): Promise<{ ok: boolean; message: string }> {
  const nav = navigator as unknown as {
    serial?: {
      requestPort: () => Promise<{
        open: (opts: { baudRate: number }) => Promise<void>;
        writable: WritableStream<Uint8Array> | null;
        close: () => Promise<void>;
      }>;
    };
  };

  if (!nav.serial) {
    return {
      ok: false,
      message: 'Web Serial API não disponível neste navegador. Use o modo Impressão Térmica 58mm/80mm abaixo.',
    };
  }

  try {
    const port = await nav.serial.requestPort();
    await port.open({ baudRate: 9600 });
    if (!port.writable) {
      await port.close();
      return { ok: false, message: 'Porta serial sem canal de escrita.' };
    }
    const writer = port.writable.getWriter();
    await writer.write(buildEscPosPayload(bike));
    writer.releaseLock();
    await port.close();
    return { ok: true, message: 'Recibo enviado para impressora térmica ESC/POS!' };
  } catch (err) {
    if (err instanceof Error && err.name === 'NotFoundError') {
      return { ok: false, message: 'Nenhuma impressora térmica selecionada.' };
    }
    return {
      ok: false,
      message: 'Não foi possível conectar via Serial USB. Use a impressão térmica padrão do navegador.',
    };
  }
}
