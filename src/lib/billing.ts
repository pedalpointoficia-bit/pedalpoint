import type { ManagerBillingStatus } from '../types';

export function formatShortDateBR(ymd: string | null | undefined): string {
  if (!ymd) return '--/--';
  if (/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    const [, m, d] = ymd.split('-');
    return `${d}/${m}`;
  }
  return ymd;
}

export function getBillingStatusBadgeClass(status: ManagerBillingStatus): string {
  switch (status) {
    case 'Pago':
      return 'bg-emerald-100 text-emerald-800 border border-emerald-200';
    case 'A Vencer':
      return 'bg-sky-100 text-sky-800 border border-sky-200';
    case 'Vencendo em 7 dias':
      return 'bg-amber-100 text-amber-800 border border-amber-300';
    case 'Vencendo Hoje':
      return 'bg-orange-100 text-orange-800 border border-orange-300';
    case 'Vencido':
      return 'bg-rose-100 text-rose-800 border border-rose-300';
    case 'Bloqueado':
      return 'bg-slate-800 text-white border border-slate-900';
    default:
      return 'bg-slate-100 text-slate-700 border border-slate-200';
  }
}

export function getBillingRowTone(status: ManagerBillingStatus): string {
  switch (status) {
    case 'Vencido':
    case 'Bloqueado':
      return 'bg-rose-50/60';
    case 'Vencendo Hoje':
    case 'Vencendo em 7 dias':
      return 'bg-amber-50/60';
    default:
      return '';
  }
}

export interface PasswordStrengthResult {
  score: number; // 0..4
  label: string;
  barColor: string;
  textColor: string;
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  if (!password) {
    return { score: 0, label: 'Digite uma senha', barColor: 'bg-slate-200', textColor: 'text-slate-400' };
  }
  let score = 0;
  if (password.length >= 6) score++;
  if (password.length >= 10) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score++;

  if (score <= 1) {
    return { score: 1, label: 'Fraca', barColor: 'bg-rose-500', textColor: 'text-rose-600' };
  }
  if (score === 2) {
    return { score: 2, label: 'Média', barColor: 'bg-amber-500', textColor: 'text-amber-600' };
  }
  if (score === 3) {
    return { score: 3, label: 'Boa', barColor: 'bg-blue-600', textColor: 'text-blue-600' };
  }
  return { score: 4, label: 'Forte', barColor: 'bg-emerald-600', textColor: 'text-emerald-600' };
}

export function generateStrongPassword(length = 12): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '@#$%&*!';
  const all = upper + lower + digits + symbols;
  const pick = (chars: string) => chars[Math.floor(Math.random() * chars.length)];
  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (chars.length < length) {
    chars.push(pick(all));
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

export function buildPixCopyPasteCode(params: {
  stationName: string;
  amount: number;
  dueDate: string;
}): string {
  const cleanStation = params.stationName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, '')
    .slice(0, 20) || 'BICICLETARIO';
  const amt = params.amount.toFixed(2);
  return `00020126580014BR.GOV.BCB.PIX0136pedalpoint.oficia@gmail.com5204000053039865405${amt}5802BR5918PEDALPOINT SISTEMAS6009SAO PAULO62180514${cleanStation.replace(/\s+/g, '')}`;
}

export function downloadCsvFile(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escape = (cell: string | number) => `"${String(cell ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
