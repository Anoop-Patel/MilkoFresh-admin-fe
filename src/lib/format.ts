import type { Frequency, Paise } from '../api/types';

export function rupees(p: Paise, opts: { sign?: boolean } = {}): string {
  const abs = Math.abs(p) / 100;
  const s = abs.toLocaleString('en-IN', { minimumFractionDigits: abs % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const sign = p < 0 ? '−' : opts.sign && p > 0 ? '+' : '';
  return `${sign}₹${s}`;
}

export const toPaise = (rupeesValue: number) => Math.round(rupeesValue * 100);

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export function fmtFrequency(f: Frequency): string {
  if (f.type === 'daily') return 'Daily';
  if (f.type === 'alternate') return 'Alternate days';
  return f.days.map((d) => DAY[d]).join(', ');
}

export const pct = (x: number, digits = 0) => `${(x * 100).toFixed(digits)}%`;

export const uuid = () => crypto.randomUUID();

export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const csv = rows
    .map((r) => r.map((c) => (/[",\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : c)).join(','))
    .join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  a.click();
  URL.revokeObjectURL(url);
}
