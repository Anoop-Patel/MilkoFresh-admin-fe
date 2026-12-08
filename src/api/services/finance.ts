import { http } from '../client';
import { EP } from '../endpoints';
import type { FinanceSummary, Payment, PaymentStatus } from '../types';

export const financeApi = {
  /** Totals for [from, to] (IST dates, inclusive) plus the previous window of the same length */
  summary: (from: string, to: string) => http.get<FinanceSummary>(EP.financeSummary, { from, to }),
  payments: (q: { from: string; to: string; status?: PaymentStatus }) => http.get<Payment[]>(EP.financePayments, q),
};
