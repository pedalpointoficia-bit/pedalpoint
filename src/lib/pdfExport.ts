import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import type { AdminStats, BikeRecord, ManagerAccountRecord, OwnerSaasOverview } from '../types';
import { formatCurrencyBRL, formatDateBR } from './formatters';

export async function downloadReceiptPdf(bike: BikeRecord): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const qrDataUrl = await QRCode.toDataURL(bike.serialNumber, {
    width: 240,
    margin: 1,
    color: { dark: '#0f172a', light: '#ffffff' },
  });

  // Header band
  doc.setFillColor(30, 58, 138); // blue-900
  doc.rect(0, 0, 210, 32, 'F');
  doc.setFillColor(16, 185, 129); // emerald-500 accent strip
  doc.rect(0, 32, 210, 2.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text('PedalPoint', 16, 16);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('SISTEMA DE GERENCIAMENTO DE BICICLETÁRIO', 16, 23);

  doc.setFont('courier', 'bold');
  doc.setFontSize(13);
  doc.text(bike.serialNumber, 194, 16, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`STATUS: ${bike.status.toUpperCase()}`, 194, 23, { align: 'right' });

  // Title
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('Comprovante de Estacionamento de Bicicleta', 16, 48);

  doc.setDrawColor(226, 232, 240);
  doc.line(16, 52, 194, 52);

  // Left Info Block
  let y = 62;
  const line = (label: string, value: string) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(label.toUpperCase(), 16, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(value || '-', 16, y + 5.5);
    y += 14;
  };

  line('Número de Série', bike.serialNumber);
  line('Cliente', bike.clientName);
  line('Telefone', bike.clientPhone);
  line('Modelo da Bicicleta', bike.bikeModel);
  line('Cor', bike.bikeColor);
  line('Data e Hora de Entrada', `${formatDateBR(bike.entryDate)} às ${bike.entryTime}`);
  if (bike.exitDate && bike.exitTime) {
    line('Data e Hora de Saída', `${formatDateBR(bike.exitDate)} às ${bike.exitTime}`);
  }
  line('Valor Cobrado', `${formatCurrencyBRL(bike.feeCharged)} (${bike.paymentStatus})`);
  if (bike.notes) {
    line('Observações', bike.notes.slice(0, 90));
  }

  // Right Block: QR Code + Photo
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(132, 58, 62, 68, 3, 3, 'S');
  doc.addImage(qrDataUrl, 'PNG', 138, 62, 50, 50);
  doc.setFont('courier', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(30, 58, 138);
  doc.text(bike.serialNumber, 163, 119, { align: 'center' });

  if (bike.photoData && bike.photoData.startsWith('data:image/')) {
    try {
      const imgFormat = bike.photoData.includes('image/png') ? 'PNG' : 'JPEG';
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      doc.text('FOTO REGISTRADA NA ENTRADA', 132, 135);
      doc.addImage(bike.photoData, imgFormat, 132, 138, 62, 46);
    } catch {
      // ignore invalid image format
    }
  }

  // Footer instructions
  doc.setDrawColor(226, 232, 240);
  doc.line(16, 266, 194, 266);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Apresente este comprovante ou o código QR na portaria para retirar sua bicicleta.', 16, 273);
  doc.text(`Emitido em ${new Date().toLocaleString('pt-BR')} · PedalPoint PWA`, 16, 279);

  doc.save(`comprovante-${bike.serialNumber}.pdf`);
}

export function downloadAdminReportPdf(stats: AdminStats, bikes: BikeRecord[]): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  // Header
  doc.setFillColor(30, 58, 138);
  doc.rect(0, 0, 210, 28, 'F');
  doc.setFillColor(16, 185, 129);
  doc.rect(0, 28, 210, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('PedalPoint — Relatório Gerencial e Ocupação', 14, 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Gerado em ${new Date().toLocaleString('pt-BR')}`, 14, 21);

  // KPI Grid
  const kpis = [
    { label: 'Bicicletas Guardadas', value: `${stats.totalParked} / ${stats.maxCapacity} (${stats.occupancyRate}%)` },
    { label: 'Total Retiradas', value: String(stats.totalExited) },
    { label: 'Faturamento Diário', value: formatCurrencyBRL(stats.dailyRevenue) },
    { label: 'Faturamento Mensal', value: formatCurrencyBRL(stats.monthlyRevenue) },
    { label: 'Faturamento Anual', value: formatCurrencyBRL(stats.annualRevenue) },
    { label: 'Pagamentos Pendentes', value: `${stats.pendingPaymentsCount} (${formatCurrencyBRL(stats.pendingPaymentsAmount)})` },
  ];

  let kx = 14;
  let ky = 38;
  kpis.forEach((k, idx) => {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(kx, ky, 58, 20, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(k.label.toUpperCase(), kx + 3, ky + 7);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(k.value, kx + 3, ky + 15);
    if ((idx + 1) % 3 === 0) {
      kx = 14;
      ky += 24;
    } else {
      kx += 62;
    }
  });

  // Recent Records Table
  let ty = 94;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(`Registros Recentes (${Math.min(bikes.length, 30)} de ${bikes.length})`, 14, ty);
  ty += 6;

  doc.setFillColor(241, 245, 249);
  doc.rect(14, ty, 182, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text('SÉRIE', 16, ty + 5);
  doc.text('CLIENTE', 50, ty + 5);
  doc.text('MODELO', 96, ty + 5);
  doc.text('ENTRADA', 136, ty + 5);
  doc.text('STATUS', 163, ty + 5);
  doc.text('VALOR', 194, ty + 5, { align: 'right' });
  ty += 9;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  for (const b of bikes.slice(0, 30)) {
    if (ty > 275) {
      doc.addPage();
      ty = 20;
    }
    doc.setTextColor(15, 23, 42);
    doc.text(b.serialNumber, 16, ty);
    doc.text(b.clientName.slice(0, 22), 50, ty);
    doc.text(b.bikeModel.slice(0, 20), 96, ty);
    doc.text(`${formatDateBR(b.entryDate)} ${b.entryTime.slice(0, 5)}`, 136, ty);
    doc.text(b.status, 163, ty);
    doc.text(formatCurrencyBRL(b.feeCharged), 194, ty, { align: 'right' });
    doc.setDrawColor(241, 245, 249);
    doc.line(14, ty + 2, 196, ty + 2);
    ty += 6.5;
  }

  doc.save(`relatorio-pedalpoint-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function downloadManagerPaymentsReportPdf(
  managers: ManagerAccountRecord[],
  overview?: OwnerSaasOverview | null,
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  doc.setFillColor(76, 29, 149); // purple-900
  doc.rect(0, 0, 210, 28, 'F');
  doc.setFillColor(16, 185, 129); // emerald-500
  doc.rect(0, 28, 210, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('PedalPoint SaaS — Relatório de Pagamentos dos Gestores', 14, 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Emitido em ${new Date().toLocaleString('pt-BR')} · Controle do Proprietário`, 14, 21);

  if (overview) {
    const kpis = [
      { label: 'Gestores Ativos', value: String(overview.activeManagersCount) },
      { label: 'Receita Mensal (MRR)', value: formatCurrencyBRL(overview.mrr) },
      { label: 'Recebido Hoje', value: formatCurrencyBRL(overview.receivedToday) },
      { label: 'A Receber no Mês', value: formatCurrencyBRL(overview.receivableThisMonth) },
      { label: 'Inadimplentes', value: String(overview.delinquentManagersCount) },
      { label: 'Bikes Guardadas', value: String(overview.totalParkedBikesAllStations) },
    ];

    let kx = 14;
    let ky = 36;
    kpis.forEach((k, idx) => {
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(kx, ky, 58, 19, 2, 2, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(k.label.toUpperCase(), kx + 3, ky + 6.5);
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text(k.value, kx + 3, ky + 14.5);
      if ((idx + 1) % 3 === 0) {
        kx = 14;
        ky += 23;
      } else {
        kx += 62;
      }
    });
  }

  let ty = overview ? 90 : 38;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(`Gestores / Bicicletários (${managers.length})`, 14, ty);
  ty += 6;

  doc.setFillColor(241, 245, 249);
  doc.rect(14, ty, 182, 7.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text('GESTOR', 16, ty + 5);
  doc.text('BICICLETÁRIO', 58, ty + 5);
  doc.text('PLANO', 105, ty + 5);
  doc.text('VENC.', 128, ty + 5);
  doc.text('STATUS', 152, ty + 5);
  doc.text('VALOR', 194, ty + 5, { align: 'right' });
  ty += 9.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  for (const m of managers) {
    if (ty > 275) {
      doc.addPage();
      ty = 20;
    }
    doc.setTextColor(15, 23, 42);
    doc.text(m.managerName.slice(0, 22), 16, ty);
    doc.text(m.stationName.slice(0, 24), 58, ty);
    doc.text(m.plan, 105, ty);
    doc.text(formatDateBR(m.nextDueDate), 128, ty);
    doc.text(m.status, 152, ty);
    doc.text(formatCurrencyBRL(m.monthlyFee), 194, ty, { align: 'right' });
    doc.setDrawColor(241, 245, 249);
    doc.line(14, ty + 2.2, 196, ty + 2.2);
    ty += 7;
  }

  doc.save(`relatorio-gestores-pedalpoint-${new Date().toISOString().slice(0, 10)}.pdf`);
}
