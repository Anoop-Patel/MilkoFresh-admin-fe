/**
 * DUMMY DATA, in memory. Delete this folder once the backend is live.
 * Lives only for the browser tab: a page reload resets it.
 */
import { addDays, istDate, istInstant, toIstIso } from '../../lib/time';
import type {
  AuditEvent,
  Complaint,
  GrowthSettings,
  Milestone,
  Referral,
  Frequency,
  Offer,
  Payment,
  PaymentMethod,
  Product,
  Rider,
  Settings,
  Subscription,
  WalletEntry,
  DeliveryStatus,
  NotDeliveredReason,
} from '../types';

// Deterministic PRNG so the dummy data is the same on every reload
let seed = 42;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)];

const today = istDate();
/** ISO timestamp for an IST wall clock time on a date */
const ts = (date: string, hh: number, mm = 0) => toIstIso(istInstant(date, `${hh}:${mm}`));

export const settings: Settings = {
  orderCutoffTime: '20:00',
  riderLockoutTime: '07:00',
  deliveryWindowStart: '05:00',
  lowBalanceDays: 2,
  timezone: 'Asia/Kolkata',
  offlineSyncGraceMinutes: 30,
  procurementBufferPct: 5,
  festivals: [
    // A dummy local festival 3 days out so the forecast shows an adjustment
    { date: addDays(today, 3), name: 'Society Utsav (sample)', upliftPct: 20 },
    { date: '2026-12-25', name: 'Christmas', upliftPct: 15 },
    { date: '2026-12-31', name: 'New Year’s Eve', upliftPct: 25 },
    { date: '2027-01-14', name: 'Makar Sankranti', upliftPct: 10 },
    { date: '2027-03-04', name: 'Holi', upliftPct: -10 },
  ],
};

export const products: Product[] = [
  // Inspired by Worli Dairy's real catalogue; units and prices of curd and 0.5 L milk are invented
  { id: 'p1', name: 'A2 Desi Cow Milk', category: 'milk', unit: '1 L', price: 6000, isActive: true, returnableBottle: true },
  { id: 'p2', name: 'A2 Desi Cow Milk', category: 'milk', unit: '500 ml', price: 3500, isActive: true, returnableBottle: true },
  { id: 'p3', name: 'A2 Buffalo Milk', category: 'milk', unit: '500 ml', price: 4500, isActive: true, returnableBottle: true },
  { id: 'p4', name: 'Fresh Curd', category: 'curd', unit: '400 g', price: 6000, isActive: true, returnableBottle: false },
  { id: 'p5', name: 'A2 Buffalo Paneer', category: 'paneer', unit: '200 g', price: 15000, isActive: true, returnableBottle: false },
  { id: 'p6', name: 'A2 Bilona Desi Ghee', category: 'ghee', unit: '400 ml', price: 84000, isActive: true, returnableBottle: false },
  { id: 'p7', name: 'A2 Bilona White Butter', category: 'butter', unit: '100 g', price: 15000, isActive: true, returnableBottle: false },
  { id: 'p8', name: 'Toned Milk', category: 'milk', unit: '500 ml', price: 3000, isActive: false, returnableBottle: true },
].map((p) => ({ ...p, category: p.category as Product['category'], createdAt: ts(addDays(today, -60), 10) }));

export const riders: (Omit<Rider, 'customerCount'>)[] = [
  { id: 'r1', name: 'Ravi Kumar', phone: '9000000101', isActive: true, routeName: 'Worli Sea Face', createdAt: ts(addDays(today, -90), 9) },
  { id: 'r2', name: 'Suresh Gowda', phone: '9000000102', isActive: true, routeName: 'Prabhadevi – Lower Parel', createdAt: ts(addDays(today, -90), 9) },
];

const FIRST = ['Aarav', 'Diya', 'Ishaan', 'Kavya', 'Rohan', 'Ananya', 'Vikram', 'Meera', 'Arjun', 'Priya', 'Karthik', 'Sneha', 'Nikhil', 'Pooja', 'Rahul', 'Lakshmi', 'Aditya', 'Neha', 'Sanjay', 'Divya'];
const LAST = ['Sharma', 'Rao', 'Iyer', 'Reddy', 'Nair', 'Menon', 'Gupta', 'Shetty', 'Patil', 'Hegde'];
const INSTR = ['Ring the bell', 'Leave at the door', 'Hang the bag on the gate', 'Do not ring, baby sleeping', 'Hand to security', 'Leave in the milk box'];

export interface MockCustomer {
  id: string;
  name: string;
  phone: string;
  address: string;
  area: string;
  lat: number;
  lng: number;
  deliveryInstructions: string;
  walletBalance: number;
  riderId: string | null;
  routeSequence: number | null;
  streakDays: number;
  bottlesDue: number;
  createdAt: string;
  paymentMode: 'wallet' | 'cod';
  referralCode: string;
}

export const customers: MockCustomer[] = Array.from({ length: 20 }, (_, i) => {
  const riderId = i < 10 ? 'r1' : i < 18 ? 'r2' : null; // last 2 are new, unassigned
  const area = riderId === 'r1' ? 'Worli' : i % 2 ? 'Prabhadevi' : 'Lower Parel';
  return {
    id: `c${i + 1}`,
    name: `${FIRST[i]} ${pick(LAST)}`,
    phone: `98000000${String(i + 1).padStart(2, '0')}`,
    address: `${pick(['Flat 402, Sea Breeze CHS', 'Flat 11B, Shanti Kunj', 'Flat 703, Orchid Heights', 'Flat 2, Sagar Darshan', 'Flat 1204, Palm Court'])}, ${area}`,
    area,
    lat: 19.0 + rand() * 0.02,
    lng: 72.81 + rand() * 0.02,
    deliveryInstructions: pick(INSTR),
    walletBalance: i === 2 || i === 11 ? 5000 : i >= 18 ? 0 : 50000 + Math.floor(rand() * 200) * 1000,
    riderId,
    routeSequence: riderId === 'r1' ? i + 1 : riderId === 'r2' ? i - 9 : null,
    streakDays: i >= 18 ? 0 : Math.floor(rand() * 45),
    bottlesDue: i >= 18 ? 0 : Math.floor(rand() * 4),
    createdAt: ts(addDays(today, i >= 18 ? -1 : -40 - i), 18),
    // Two customers on the Prabhadevi route pay the rider in cash
    paymentMode: (i === 15 || i === 16 ? 'cod' : 'wallet') as 'wallet' | 'cod',
    referralCode: `${FIRST[i].toUpperCase().slice(0, 5)}${(i + 1) * 7}`,
  };
});

const freqs: Frequency[] = [{ type: 'daily' }, { type: 'daily' }, { type: 'daily' }, { type: 'alternate' }, { type: 'weekdays', days: [1, 3, 5] }];

export const subscriptions: Subscription[] = [];
customers.slice(0, 18).forEach((c, i) => {
  const milk = products[i % 3];
  subscriptions.push({
    id: `s${subscriptions.length + 1}`,
    customerId: c.id,
    productId: milk.id,
    productName: milk.name,
    unit: milk.unit,
    quantity: i % 4 === 0 ? 2 : 1,
    frequency: freqs[i % freqs.length],
    startDate: addDays(today, -30),
    status: 'active',
  });
  if (i % 3 === 0) {
    subscriptions.push({
      id: `s${subscriptions.length + 1}`,
      customerId: c.id,
      productId: 'p4',
      productName: 'Fresh Curd',
      unit: '400 g',
      quantity: 1,
      frequency: { type: 'daily' },
      startDate: addDays(today, -20),
      status: 'active',
    });
  }
});
// One customer on vacation over tomorrow
const vac = subscriptions.find((s) => s.customerId === 'c7')!;
vac.status = 'paused';
vac.pause = { from: addDays(today, 1), to: addDays(today, 4) };

/** Skips of a single delivery date */
export const skips: { subscriptionId: string; date: string }[] = [
  { subscriptionId: subscriptions.find((s) => s.customerId === 'c4')!.id, date: addDays(today, 1) },
];
/** One-time add-ons */
export const addOns: { customerId: string; productId: string; qty: number; date: string }[] = [
  { customerId: 'c1', productId: 'p4', qty: 1, date: addDays(today, 1) },
  { customerId: 'c12', productId: 'p5', qty: 1, date: addDays(today, 1) },
  { customerId: 'c15', productId: 'p7', qty: 2, date: addDays(today, 1) },
];

export function isDue(s: Subscription, date: string): boolean {
  if (s.status === 'cancelled' || date < s.startDate) return false;
  if (s.pause && date >= s.pause.from && date <= s.pause.to) return false;
  if (skips.some((k) => k.subscriptionId === s.id && k.date === date)) return false;
  const f = s.frequency;
  if (f.type === 'daily') return true;
  const diff = Math.round((Date.parse(date) - Date.parse(s.startDate)) / 86_400_000);
  if (f.type === 'alternate') return diff % 2 === 0;
  return f.days.includes(new Date(`${date}T00:00:00Z`).getUTCDay());
}

export function dailyCost(customerId: string): number {
  return subscriptions
    .filter((s) => s.customerId === customerId && s.status !== 'cancelled')
    .reduce((sum, s) => {
      const p = products.find((x) => x.id === s.productId)!;
      const perWeek = s.frequency.type === 'daily' ? 7 : s.frequency.type === 'alternate' ? 3.5 : s.frequency.days.length;
      return sum + Math.round((p.price * s.quantity * perWeek) / 7);
    }, 0);
}

// ---------- Wallet history: 7 days of deductions + a recharge ----------
export const walletEntries: WalletEntry[] = [];
customers.slice(0, 18).forEach((c) => {
  let bal = c.walletBalance;
  const rows: WalletEntry[] = [];
  for (let d = 0; d >= -7; d--) {
    const date = addDays(today, d);
    const subs = subscriptions.filter((s) => s.customerId === c.id && isDue(s, date));
    for (const s of subs) {
      const p = products.find((x) => x.id === s.productId)!;
      const amt = p.price * s.quantity;
      rows.push({
        id: `w${c.id}-${date}-${s.id}`,
        customerId: c.id,
        type: 'deduction',
        amount: -amt,
        balanceAfter: bal,
        description: `${s.productName} ${s.unit} × ${s.quantity} delivered`,
        createdBy: 'system',
        createdAt: ts(date, 6, 10),
      });
      bal += amt;
    }
  }
  rows.push({
    id: `w${c.id}-rch`,
    customerId: c.id,
    type: 'recharge',
    amount: 200000,
    balanceAfter: bal,
    description: 'Recharge via Razorpay (UPI)',
    createdBy: 'customer',
    createdAt: ts(addDays(today, -8), 21, 15),
  });
  rows.push({
    id: `w${c.id}-bonus`,
    customerId: c.id,
    type: 'offer',
    amount: 10000,
    balanceAfter: bal + 10000,
    description: 'Offer RECHARGE2K: ₹100 bonus on ₹2,000 recharge',
    createdBy: 'system',
    createdAt: ts(addDays(today, -8), 21, 15),
  });
  walletEntries.push(...rows);
});

// ---------- Offers ----------
export const offers: Offer[] = [
  {
    id: 'o1', code: 'TRY3', title: '3 days of milk for ₹99', description: 'New customers try 3 days of 500 ml A2 milk for ₹99 in total (₹33 a day), then continue only if they like it.',
    type: 'trial_price', value: 3300, trialDays: 3, eligibility: 'new_customers',
    startDate: addDays(today, -30), endDate: addDays(today, 60), usageLimitPerCustomer: 1, isActive: true, createdAt: ts(addDays(today, -30), 10),
  },
  {
    id: 'o2', code: 'RECHARGE2K', title: '₹100 bonus on ₹2,000', description: 'Recharge ₹2,000 or more and get ₹100 extra in your wallet.',
    type: 'recharge_bonus', value: 10000, minRecharge: 200000, eligibility: 'all_customers',
    startDate: addDays(today, -30), endDate: addDays(today, 30), usageLimitPerCustomer: 3, isActive: true, createdAt: ts(addDays(today, -30), 10),
  },
  {
    id: 'o3', code: 'MONTH10', title: '10% off a 1 month plan', description: '10% extra wallet credit when you prepay a month (₹1,800 or more), up to ₹200.',
    type: 'percent_off_recharge', value: 10, minRecharge: 180000, maxDiscount: 20000, eligibility: 'all_customers',
    startDate: addDays(today, 7), endDate: addDays(today, 37), usageLimitPerCustomer: 1, isActive: true, createdAt: ts(addDays(today, -2), 10),
  },
];
export const redemptions: { offerId: string; customerId: string; discount: number }[] = [
  ...customers.slice(0, 18).map((c) => ({ offerId: 'o2', customerId: c.id, discount: 10000 })),
  ...customers.slice(0, 5).map((c) => ({ offerId: 'o1', customerId: c.id, discount: 3 * (3500 - 3300) })),
];

// ---------- Complaints ----------
export const complaints: Complaint[] = [
  { id: 'cp1', customerId: 'c3', customerName: customers[2].name, orderId: `ord-${addDays(today, -1)}-c3`, deliveryDate: addDays(today, -1), type: 'spoilt', description: 'Milk smelled sour when boiled.', photoUrl: 'https://placehold.co/400x300?text=Spoilt+milk', status: 'open', refundAmount: null, resolutionNote: null, createdAt: ts(addDays(today, -1), 7, 40) },
  { id: 'cp2', customerId: 'c11', customerName: customers[10].name, orderId: `ord-${today}-c11`, deliveryDate: today, type: 'leaked', description: 'Packet was leaking, half the milk lost.', photoUrl: 'https://placehold.co/400x300?text=Leaked+packet', status: 'open', refundAmount: null, resolutionNote: null, createdAt: ts(today, 7, 5) },
  { id: 'cp3', customerId: 'c6', customerName: customers[5].name, orderId: `ord-${addDays(today, -2)}-c6`, deliveryDate: addDays(today, -2), type: 'missed', description: 'Not delivered but app shows delivered.', photoUrl: null, status: 'open', refundAmount: null, resolutionNote: null, createdAt: ts(addDays(today, -2), 8, 0) },
  { id: 'cp4', customerId: 'c9', customerName: customers[8].name, orderId: `ord-${addDays(today, -4)}-c9`, deliveryDate: addDays(today, -4), type: 'spoilt', description: 'Curd was too sour.', photoUrl: null, status: 'refunded', refundAmount: 5000, resolutionNote: 'Refunded curd to wallet.', createdAt: ts(addDays(today, -4), 9, 0) },
];

// ---------- Today's stops: a fixed "fate" per stop, revealed as time passes ----------
export interface MockStop {
  orderId: string;
  customerId: string;
  riderId: string;
  sequence: number;
  /** Minute after window start at which the rider reaches this stop */
  etaMin: number;
  outcome: DeliveryStatus;
  reason?: NotDeliveredReason;
}
export const todayStops: MockStop[] = customers
  .filter((c) => c.riderId && subscriptions.some((s) => s.customerId === c.id && isDue(s, today)))
  .map((c) => ({
    orderId: `ord-${today}-${c.id}`,
    customerId: c.id,
    riderId: c.riderId!,
    sequence: c.routeSequence!,
    etaMin: c.routeSequence! * 9,
    outcome: c.id === 'c5' || c.id === 'c14' ? 'not_delivered' : c.id === 'c17' ? 'pending' : 'delivered',
    reason: c.id === 'c5' ? 'gate_locked' : c.id === 'c14' ? 'customer_unavailable' : undefined,
  }));

/** 60 days of history for reports: slow growth plus a weekday pattern (weekends a little busier) */
const WEEKDAY_FACTOR = [1.15, 0.95, 0.95, 1.0, 1.0, 1.05, 1.2]; // Sun..Sat
export const history = Array.from({ length: 60 }, (_, k) => {
  const date = addDays(today, -60 + k);
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
  const planned = Math.round((10 + (k / 60) * 6 + rand() * 2) * WEEKDAY_FACTOR[dow]);
  const notDelivered = Math.floor(rand() * 3);
  const skipped = Math.floor(rand() * 3);
  const delivered = planned - notDelivered;
  return { date, planned, delivered, notDelivered, skipped, revenue: delivered * (6500 + Math.floor(rand() * 25) * 100), discounts: Math.floor(rand() * 3) * 10000 };
});

export const admin = { id: 'a1', name: 'Ops Admin', email: 'admin@milkofresh.test', password: 'admin123' };

// ---------- Razorpay recharges (test mode), 60 days ----------
const AMOUNTS = [50000, 100000, 100000, 200000, 200000, 300000];
export const payments: Payment[] = [];
for (let k = -60; k <= 0; k++) {
  const date = addDays(today, k);
  const n = 1 + Math.floor(rand() * 3);
  for (let j = 0; j < n; j++) {
    const c = customers[Math.floor(rand() * 18)];
    const amount = AMOUNTS[Math.floor(rand() * AMOUNTS.length)];
    const r = rand();
    const method: PaymentMethod = r < 0.7 ? 'upi' : r < 0.95 ? 'card' : 'netbanking';
    const failed = rand() < 0.08;
    const bonus = !failed && amount >= 200000 ? 10000 : 0;
    const id = `pay${payments.length + 1}`;
    payments.push({
      id,
      razorpayOrderId: `order_TEST${String(payments.length + 1).padStart(6, '0')}`,
      razorpayPaymentId: failed ? null : `pay_TEST${String(payments.length + 1).padStart(6, '0')}`,
      customerId: c.id,
      customerName: c.name,
      amount,
      bonus,
      offerCode: bonus ? 'RECHARGE2K' : null,
      method,
      status: failed ? 'failed' : 'captured',
      verifiedBy: failed ? null : rand() < 0.85 ? 'signature' : 'webhook',
      createdAt: ts(date, 18 + Math.floor(rand() * 4), Math.floor(rand() * 60)),
    });
  }
}

// =====================================================================
// Newer admin features. A separate hash (not the PRNG above) keeps the
// existing dummy data identical.
// =====================================================================

/** Deterministic 0..1 from a string */
export function hash01(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10_000) / 10_000;
}

// ---------- Milestones and rewards ----------
export const milestones: Milestone[] = [
  { id: 'm1', streakDays: 7, badge: 'First week', rewardKind: 'wallet_credit', rewardAmount: 2000, isActive: true },
  { id: 'm2', streakDays: 30, badge: 'Monthly regular', rewardKind: 'free_addon', rewardAmount: 0, rewardProductId: 'p4', rewardQty: 1, isActive: true },
  { id: 'm3', streakDays: 100, badge: 'Century', rewardKind: 'wallet_credit', rewardAmount: 10000, isActive: true },
];

// ---------- Growth: referrals, levels, scratch cards ----------
export const growth: GrowthSettings = {
  referral: { enabled: true, referrerCredit: 5000, refereeCredit: 5000, maxPerReferrer: 10 },
  levels: [
    { id: 'l1', name: 'Silver', minTenureDays: 30, minStreakDays: 7, cashbackPct: 1, perks: '1% cashback on recharges' },
    { id: 'l2', name: 'Gold', minTenureDays: 50, minStreakDays: 30, cashbackPct: 2, perks: '2% cashback, priority support, free curd on birthdays' },
  ],
  scratchCard: {
    enabled: true,
    minRecharge: 100000,
    monthlyBudget: 500000,
    prizes: [
      { label: 'Better luck next time', amount: 0, weight: 50 },
      { label: '₹10 cashback', amount: 1000, weight: 30 },
      { label: '₹25 cashback', amount: 2500, weight: 15 },
      { label: '₹100 cashback', amount: 10000, weight: 5 },
    ],
  },
};

export const referrals: Referral[] = [
  { id: 'rf1', code: customers[0].referralCode, referrerId: 'c1', referrerName: customers[0].name, refereeId: 'c19', refereeName: customers[18].name, status: 'pending', createdAt: ts(addDays(today, -1), 18, 5) },
  { id: 'rf2', code: customers[2].referralCode, referrerId: 'c3', referrerName: customers[2].name, refereeId: 'c20', refereeName: customers[19].name, status: 'pending', createdAt: ts(addDays(today, -1), 19, 30) },
  { id: 'rf3', code: customers[1].referralCode, referrerId: 'c2', referrerName: customers[1].name, refereeId: 'c15', refereeName: customers[14].name, status: 'credited', createdAt: ts(addDays(today, -26), 9, 0), creditedAt: ts(addDays(today, -25), 6, 20) },
  { id: 'rf4', code: customers[4].referralCode, referrerId: 'c5', referrerName: customers[4].name, refereeId: 'c16', refereeName: customers[15].name, status: 'credited', createdAt: ts(addDays(today, -24), 20, 10), creditedAt: ts(addDays(today, -23), 6, 40) },
  { id: 'rf5', code: customers[7].referralCode, referrerId: 'c8', referrerName: customers[7].name, refereeId: 'c18', refereeName: customers[17].name, status: 'blocked', blockReason: 'Same phone device as the referrer', createdAt: ts(addDays(today, -22), 21, 0) },
];

// ---------- Audit log (seeded history; new admin actions are appended) ----------
export const auditEvents: AuditEvent[] = [
  { id: 'au1', at: ts(addDays(today, -6), 11, 12), actor: { type: 'admin', id: 'a1', name: 'Ops Admin' }, action: 'product.update', entity: { type: 'product', id: 'p8', label: 'Toned Milk 500 ml' }, summary: 'Switched off Toned Milk 500 ml', changes: [{ field: 'isActive', from: true, to: false }] },
  { id: 'au2', at: ts(addDays(today, -4), 9, 30), actor: { type: 'admin', id: 'a1', name: 'Ops Admin' }, action: 'complaint.refund', entity: { type: 'complaint', id: 'cp4', label: `Complaint from ${customers[8].name}` }, summary: 'Refunded ₹50 to wallet for sour curd', changes: [{ field: 'status', from: 'open', to: 'refunded' }] },
  { id: 'au3', at: ts(addDays(today, -3), 16, 45), actor: { type: 'admin', id: 'a1', name: 'Ops Admin' }, action: 'route.assign', entity: { type: 'rider', id: 'r2', label: 'Suresh Gowda' }, summary: 'Reordered Prabhadevi – Lower Parel route (8 stops)' },
  { id: 'au4', at: ts(addDays(today, -2), 10, 5), actor: { type: 'admin', id: 'a1', name: 'Ops Admin' }, action: 'offer.create', entity: { type: 'offer', id: 'o3', label: 'MONTH10' }, summary: 'Created offer MONTH10, starts in 9 days' },
  { id: 'au5', at: ts(addDays(today, -1), 6, 32), actor: { type: 'system', id: 'system', name: 'System' }, action: 'reward.grant', entity: { type: 'customer', id: 'c2', label: customers[1].name }, summary: 'Milestone “First week” reached: ₹20 credited' },
  { id: 'au6', at: ts(addDays(today, -1), 7, 4), actor: { type: 'rider', id: 'r2', name: 'Suresh Gowda' }, action: 'sync.rejected', entity: { type: 'order', id: `ord-${addDays(today, -1)}-c17`, label: customers[16].name }, summary: 'Offline “delivered” rejected: reached the server 41 min after lockout' },
];
