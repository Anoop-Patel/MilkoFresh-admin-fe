/**
 * API contract between the admin panel and the MilkoFresh backend.
 * The backend must return exactly these shapes. Money is always in paise
 * (integer) to avoid floating point errors; dates are IST calendar dates
 * as "YYYY-MM-DD"; timestamps are ISO-8601 strings.
 */

export type ISODate = string; // "2026-12-08" (IST calendar date)
export type ISODateTime = string; // "2026-12-08T05:42:00+05:30"
export type Paise = number; // ₹60.00 = 6000

// ---------- Auth ----------
export interface AdminUser {
  id: string;
  name: string;
  email: string;
}
export interface LoginRequest {
  email: string;
  password: string;
}
export interface LoginResponse {
  token: string;
  user: AdminUser;
}

// ---------- Products ----------
export type ProductCategory = 'milk' | 'curd' | 'paneer' | 'ghee' | 'butter' | 'other';
export interface Product {
  id: string;
  name: string;
  category: ProductCategory;
  unit: string; // "500 ml", "1 L", "200 g"
  price: Paise;
  isActive: boolean;
  /** Ships in a returnable glass bottle */
  returnableBottle: boolean;
  createdAt: ISODateTime;
}
export type ProductInput = Omit<Product, 'id' | 'createdAt'>;

// ---------- Subscriptions ----------
export type Frequency =
  | { type: 'daily' }
  | { type: 'alternate' }
  | { type: 'weekdays'; days: number[] }; // 0 = Sunday ... 6 = Saturday

export type SubscriptionStatus = 'active' | 'paused' | 'cancelled';
export interface Subscription {
  id: string;
  customerId: string;
  productId: string;
  productName: string;
  unit: string;
  quantity: number;
  frequency: Frequency;
  startDate: ISODate;
  status: SubscriptionStatus;
  pause?: { from: ISODate; to: ISODate };
}

// ---------- Customers ----------
export interface Customer {
  id: string;
  name: string;
  phone: string;
  address: string;
  area: string;
  lat: number;
  lng: number;
  deliveryInstructions: string;
  walletBalance: Paise;
  /** Daily cost of active subscriptions, used for the low balance warning */
  dailySubscriptionCost: Paise;
  riderId: string | null;
  riderName: string | null;
  routeSequence: number | null;
  streakDays: number;
  bottlesDue: number;
  subscriptions: Subscription[];
  createdAt: ISODateTime;
}

// ---------- Wallet ----------
export type WalletEntryType = 'recharge' | 'deduction' | 'credit' | 'debit' | 'offer' | 'refund' | 'reward';
export interface WalletEntry {
  id: string;
  customerId: string;
  type: WalletEntryType;
  /** positive = money in, negative = money out */
  amount: Paise;
  balanceAfter: Paise;
  description: string;
  reason?: string;
  createdBy: 'system' | 'admin' | 'customer';
  createdAt: ISODateTime;
}
export interface WalletAdjustmentRequest {
  direction: 'credit' | 'debit';
  amount: Paise;
  reason: string; // required
  /** Client generated UUID so a double click never adjusts twice */
  idempotencyKey: string;
}

// ---------- Customer order tracking ----------
/**
 * scheduled: before cutoff, can still change
 * locked: after cutoff, packed for delivery
 * pending: out for delivery today
 * paused: inside a vacation pause
 */
export type OrderStatus = 'scheduled' | 'locked' | 'pending' | 'delivered' | 'not_delivered' | 'skipped' | 'paused';
export interface CustomerOrder {
  orderId: string;
  date: ISODate;
  status: OrderStatus;
  items: { productName: string; unit: string; qty: number; addOn?: boolean }[];
  amount: Paise;
  /** True once the wallet was debited for this order */
  charged: boolean;
  riderName: string | null;
  markedAt?: ISODateTime;
  reason?: NotDeliveredReason;
  proof?: { kind: 'gps' | 'photo'; lat?: number; lng?: number; photoUrl?: string };
  note?: string;
}

// ---------- Riders & routes ----------
export interface Rider {
  id: string;
  name: string;
  phone: string;
  isActive: boolean;
  routeName: string;
  customerCount: number;
  createdAt: ISODateTime;
}
export type RiderInput = Pick<Rider, 'name' | 'phone' | 'routeName' | 'isActive'>;

export interface RouteStop {
  customerId: string;
  customerName: string;
  address: string;
  area: string;
  sequence: number;
}
export interface RiderRoute {
  riderId: string;
  stops: RouteStop[];
}
export interface AssignRouteRequest {
  /** Ordered list of customer ids: the index is the stop sequence */
  customerIds: string[];
}

// ---------- Demand ----------
export interface DemandLine {
  productId: string;
  productName: string;
  unit: string;
  subscriptionQty: number;
  addOnQty: number;
  totalQty: number;
  /** Units removed by skips and pauses, for visibility */
  skippedQty: number;
}
export interface DemandSheet {
  deliveryDate: ISODate;
  /** True once the server time passes the order cutoff */
  locked: boolean;
  lockedAt: ISODateTime | null;
  cutoffAt: ISODateTime;
  lines: DemandLine[];
  totalOrders: number;
  byRider: { riderId: string; riderName: string; lines: { productId: string; qty: number }[] }[];
}

// ---------- Today's deliveries ----------
export type DeliveryStatus = 'pending' | 'delivered' | 'not_delivered' | 'skipped';
export type NotDeliveredReason =
  | 'customer_unavailable'
  | 'gate_locked'
  | 'address_not_found'
  | 'missed_delivery_window';

export interface RouteProgress {
  riderId: string;
  riderName: string;
  routeName: string;
  total: number;
  delivered: number;
  pending: number;
  notDelivered: number;
  lastActivityAt: ISODateTime | null;
}
export interface DeliveryStop {
  orderId: string;
  customerName: string;
  address: string;
  sequence: number;
  items: { productName: string; unit: string; qty: number }[];
  status: DeliveryStatus;
  reason?: NotDeliveredReason;
  markedAt?: ISODateTime;
}
export interface TodayStatus {
  date: ISODate;
  lockoutAt: ISODateTime;
  locked: boolean;
  routes: RouteProgress[];
}

// ---------- Settings ----------
export interface Settings {
  /** "HH:mm" in IST */
  orderCutoffTime: string;
  riderLockoutTime: string;
  deliveryWindowStart: string;
  lowBalanceDays: number;
  timezone: 'Asia/Kolkata';
}

// ---------- Offers ----------
export type OfferType = 'trial_price' | 'recharge_bonus' | 'free_days' | 'percent_off_recharge';
export type OfferEligibility = 'new_customers' | 'all_customers' | 'existing_customers';
export interface Offer {
  id: string;
  code: string;
  title: string;
  description: string;
  type: OfferType;
  /**
   * trial_price: price per unit in paise for trialDays
   * recharge_bonus: bonus paise credited
   * free_days: number of free days
   * percent_off_recharge: percent (1-100)
   */
  value: number;
  /** recharge_bonus / percent_off_recharge: minimum recharge in paise */
  minRecharge?: Paise;
  /** trial_price: number of days the trial price applies */
  trialDays?: number;
  /** percent_off_recharge: maximum discount in paise */
  maxDiscount?: Paise;
  eligibility: OfferEligibility;
  startDate: ISODate;
  endDate: ISODate;
  usageLimitPerCustomer: number;
  isActive: boolean;
  createdAt: ISODateTime;
}
export type OfferInput = Omit<Offer, 'id' | 'createdAt'>;
export interface OfferStats {
  offerId: string;
  customersUsed: number;
  totalRedemptions: number;
  totalDiscount: Paise;
}

// ---------- Complaints ----------
export type ComplaintType = 'spoilt' | 'leaked' | 'missed' | 'other';
export type ComplaintStatus = 'open' | 'resolved' | 'refunded';
export interface Complaint {
  id: string;
  customerId: string;
  customerName: string;
  orderId: string;
  deliveryDate: ISODate;
  type: ComplaintType;
  description: string;
  photoUrl: string | null;
  status: ComplaintStatus;
  refundAmount: Paise | null;
  resolutionNote: string | null;
  createdAt: ISODateTime;
}
export interface ResolveComplaintRequest {
  action: 'resolve' | 'refund';
  note: string;
  refundAmount?: Paise;
  idempotencyKey: string;
}

// ---------- Reports / dashboard ----------
export interface DailyReport {
  date: ISODate;
  revenue: Paise;
  ordersPlanned: number;
  delivered: number;
  notDelivered: number;
  skipped: number;
  notDeliveredRate: number; // 0..1
  discountsGiven: Paise;
}
export interface DashboardSummary {
  today: ISODate;
  /** Headline metric: share of planned stops delivered within the window today */
  onTimeDeliveryRate: number;
  todayDelivered: number;
  todayPlanned: number;
  todayRevenue: Paise;
  activeSubscribers: number;
  lowBalanceCustomers: number;
  openComplaints: number;
  tomorrowOrders: number;
  cutoffAt: ISODateTime;
  demandLocked: boolean;
}

// ---------- Finance ----------
export type PaymentMethod = 'upi' | 'card' | 'netbanking';
export type PaymentStatus = 'captured' | 'failed' | 'pending';
/** One wallet recharge attempt through Razorpay (test mode) */
export interface Payment {
  id: string;
  razorpayOrderId: string;
  razorpayPaymentId: string | null;
  customerId: string;
  customerName: string;
  amount: Paise;
  /** Offer bonus credited on top, if any */
  bonus: Paise;
  offerCode: string | null;
  method: PaymentMethod;
  status: PaymentStatus;
  /** How the server confirmed it before crediting the wallet */
  verifiedBy: 'signature' | 'webhook' | null;
  createdAt: ISODateTime;
}

export interface FinanceDay {
  date: ISODate;
  /** Value of delivered orders (gross sales) */
  turnover: Paise;
  /** Money in through Razorpay recharges */
  collections: Paise;
  refunds: Paise;
  discounts: Paise;
}
export interface FinanceTotals {
  turnover: Paise;
  collections: Paise;
  refunds: Paise;
  /** Offer bonuses + milestone rewards credited */
  discounts: Paise;
  /** turnover - refunds - discounts */
  netRevenue: Paise;
  deliveredOrders: number;
}
export interface FinanceSummary {
  from: ISODate;
  to: ISODate;
  current: FinanceTotals;
  /** Same-length window just before `from`, for trends */
  previous: FinanceTotals;
  /** Prepaid money customers hold right now: a liability, not revenue */
  walletFloat: Paise;
  /** Money that can still be lost to churn: balances of customers under 2 days of cover */
  lowBalanceExposure: Paise;
  avgOrderValue: Paise;
  manualCredits: Paise;
  manualDebits: Paise;
  failedPayments: number;
  daily: FinanceDay[];
  byProduct: { productId: string; productName: string; unit: string; units: number; turnover: Paise }[];
  byMethod: { method: PaymentMethod; amount: Paise; count: number }[];
}

// ---------- Common ----------
export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
export interface ApiError {
  status: number;
  code: string;
  message: string;
}
