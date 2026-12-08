import { http } from '../client';
import { EP } from '../endpoints';
import type { Customer, CustomerOrder, Paginated, RewardGrant, SupportActionRequest, SupportActionResult, WalletAdjustmentRequest, WalletEntry } from '../types';

export interface CustomerQuery {
  search?: string;
  riderId?: string;
  lowBalance?: boolean;
  page?: number;
  pageSize?: number;
}

export const customersApi = {
  list: (q: CustomerQuery = {}) => http.get<Paginated<Customer>>(EP.customers, { ...q }),
  get: (id: string) => http.get<Customer>(EP.customer(id)),
  wallet: (id: string) => http.get<WalletEntry[]>(EP.customerWallet(id)),
  /** Recent and upcoming orders, newest first (past 7 days to day after tomorrow) */
  orders: (id: string) => http.get<CustomerOrder[]>(EP.customerOrders(id)),
  adjustWallet: (id: string, body: WalletAdjustmentRequest) =>
    http.post<WalletEntry>(EP.customerWalletAdjust(id), body, body.idempotencyKey),
  /** Skip, pause, resume, change quantity or add an add-on on the customer's behalf */
  act: (id: string, body: SupportActionRequest) => http.post<SupportActionResult>(EP.customerActions(id), body, body.idempotencyKey),
  rewards: (id: string) => http.get<RewardGrant[]>(EP.customerRewards(id)),
};
