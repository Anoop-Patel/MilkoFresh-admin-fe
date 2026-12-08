/**
 * MOCK BACKEND. Answers the same method + path the real backend will serve.
 * Delete this folder once VITE_USE_MOCK=false works against the real API.
 */
import { HttpError, type HttpMethod } from '../client';
import { addDays, istDate, istInstant, toIstIso } from '../../lib/time';
import * as db from './data';
import type {
  AssignRouteRequest,
  Customer,
  CustomerOrder,
  DailyReport,
  DashboardSummary,
  DeliveryStatus,
  DeliveryStop,
  DemandLine,
  DemandSheet,
  FinanceDay,
  FinanceSummary,
  FinanceTotals,
  Payment,
  NotDeliveredReason,
  Offer,
  OfferInput,
  OfferStats,
  Product,
  ProductInput,
  ResolveComplaintRequest,
  Rider,
  RiderInput,
  RouteProgress,
  Settings,
  TodayStatus,
  WalletAdjustmentRequest,
  WalletEntry,
} from '../types';

type Handler = (p: Record<string, string>, q: URLSearchParams, body: any) => unknown;
const routes: [HttpMethod, RegExp, string[], Handler][] = [];
function on(method: HttpMethod, pattern: string, h: Handler) {
  const keys: string[] = [];
  const re = new RegExp(
    '^' + pattern.replace(/\./g, '\\.').replace(/:(\w+)/g, (_, k) => (keys.push(k), '([^/]+)')) + '$',
  );
  routes.push([method, re, keys, h]);
}

const idempotent = new Map<string, unknown>();
const now = () => new Date();
const today = () => istDate();
const nid = (prefix: string) => `${prefix}${Math.random().toString(36).slice(2, 8)}`;
const notFound = (what: string) => new HttpError(404, 'not_found', `${what} not found`);
const bad = (msg: string) => new HttpError(400, 'validation_error', msg);

// ---------- derived views ----------
function toCustomer(c: db.MockCustomer): Customer {
  const rider = db.riders.find((r) => r.id === c.riderId);
  return {
    ...c,
    riderName: rider?.name ?? null,
    dailySubscriptionCost: db.dailyCost(c.id),
    subscriptions: db.subscriptions.filter((s) => s.customerId === c.id),
  };
}

function toRider(r: (typeof db.riders)[number]): Rider {
  return { ...r, customerCount: db.customers.filter((c) => c.riderId === r.id).length };
}

function stopState(s: db.MockStop): { status: DeliveryStatus; reason?: NotDeliveredReason; markedAt?: string } {
  const start = istInstant(today(), db.settings.deliveryWindowStart).getTime();
  const lockout = istInstant(today(), db.settings.riderLockoutTime).getTime();
  const t = now().getTime();
  const markedAt = toIstIso(new Date(start + s.etaMin * 60_000));
  if (t >= lockout) {
    if (s.outcome === 'pending') return { status: 'not_delivered', reason: 'missed_delivery_window', markedAt: toIstIso(new Date(lockout)) };
    return { status: s.outcome, reason: s.reason, markedAt };
  }
  if (t >= start + s.etaMin * 60_000 && s.outcome !== 'pending') return { status: s.outcome, reason: s.reason, markedAt };
  return { status: 'pending' };
}

function routeProgress(): RouteProgress[] {
  return db.riders.map((r) => {
    const stops = db.todayStops.filter((s) => s.riderId === r.id).map((s) => stopState(s));
    const marked = stops.map((s) => s.markedAt).filter(Boolean).sort() as string[];
    return {
      riderId: r.id,
      riderName: r.name,
      routeName: r.routeName,
      total: stops.length,
      delivered: stops.filter((s) => s.status === 'delivered').length,
      pending: stops.filter((s) => s.status === 'pending').length,
      notDelivered: stops.filter((s) => s.status === 'not_delivered').length,
      lastActivityAt: marked.at(-1) ?? null,
    };
  });
}

/** Once a date locks it stays locked, even if the cutoff setting changes later */
const lockedDates = new Map<string, Date>();
function demandFor(date: string): DemandSheet {
  const configuredCutoff = istInstant(addDays(date, -1), db.settings.orderCutoffTime);
  if (!lockedDates.has(date) && now() >= configuredCutoff) lockedDates.set(date, configuredCutoff);
  const locked = lockedDates.has(date);
  const cutoffAt = lockedDates.get(date) ?? configuredCutoff;
  const map = new Map<string, DemandLine>();
  const line = (productId: string) => {
    if (!map.has(productId)) {
      const p = db.products.find((x) => x.id === productId)!;
      map.set(productId, { productId, productName: p.name, unit: p.unit, subscriptionQty: 0, addOnQty: 0, totalQty: 0, skippedQty: 0 });
    }
    return map.get(productId)!;
  };
  const byRider = new Map<string, Map<string, number>>();
  const addRider = (customerId: string, productId: string, qty: number) => {
    const rid = db.customers.find((c) => c.id === customerId)?.riderId;
    if (!rid) return;
    const m = byRider.get(rid) ?? new Map();
    m.set(productId, (m.get(productId) ?? 0) + qty);
    byRider.set(rid, m);
  };
  const orderCustomers = new Set<string>();

  for (const s of db.subscriptions) {
    if (s.status === 'cancelled' || date < s.startDate) continue;
    const cust = db.customers.find((c) => c.id === s.customerId);
    if (!cust?.riderId) continue;
    if (db.isDue(s, date)) {
      line(s.productId).subscriptionQty += s.quantity;
      addRider(s.customerId, s.productId, s.quantity);
      orderCustomers.add(s.customerId);
    } else {
      // would it have been due without the skip/pause?
      const wouldBe = db.isDue({ ...s, pause: undefined, status: 'active' }, date) ||
        db.skips.some((k) => k.subscriptionId === s.id && k.date === date);
      if (wouldBe) line(s.productId).skippedQty += s.quantity;
    }
  }
  for (const a of db.addOns.filter((x) => x.date === date)) {
    line(a.productId).addOnQty += a.qty;
    addRider(a.customerId, a.productId, a.qty);
    orderCustomers.add(a.customerId);
  }
  const lines = [...map.values()].map((l) => ({ ...l, totalQty: l.subscriptionQty + l.addOnQty }));
  return {
    deliveryDate: date,
    locked,
    lockedAt: locked ? toIstIso(cutoffAt) : null,
    cutoffAt: toIstIso(cutoffAt),
    lines: lines.sort((a, b) => a.productId.localeCompare(b.productId)),
    totalOrders: orderCustomers.size,
    byRider: [...byRider.entries()].map(([riderId, m]) => ({
      riderId,
      riderName: db.riders.find((r) => r.id === riderId)!.name,
      lines: [...m.entries()].map(([productId, qty]) => ({ productId, qty })),
    })),
  };
}

function todayReport(): DailyReport {
  let revenue = 0;
  let delivered = 0;
  let notDelivered = 0;
  for (const s of db.todayStops) {
    const st = stopState(s);
    if (st.status === 'delivered') {
      delivered++;
      revenue += db.subscriptions
        .filter((x) => x.customerId === s.customerId && db.isDue(x, today()))
        .reduce((sum, x) => sum + db.products.find((p) => p.id === x.productId)!.price * x.quantity, 0);
    }
    if (st.status === 'not_delivered') notDelivered++;
  }
  const planned = db.todayStops.length;
  return { date: today(), revenue, ordersPlanned: planned, delivered, notDelivered, skipped: 1, notDeliveredRate: planned ? notDelivered / planned : 0, discountsGiven: 0 };
}

// ---------- routes ----------
on('POST', '/admin/auth/login', (_p, _q, b) => {
  if (b?.email !== db.admin.email || b?.password !== db.admin.password)
    throw new HttpError(401, 'invalid_credentials', 'Wrong email or password');
  return { token: 'mock-token', user: { id: db.admin.id, name: db.admin.name, email: db.admin.email } };
});
on('GET', '/admin/auth/me', () => ({ id: db.admin.id, name: db.admin.name, email: db.admin.email }));

on('GET', '/admin/dashboard', (): DashboardSummary => {
  const t = todayReport();
  const d = demandFor(addDays(today(), 1));
  const cust = db.customers.map(toCustomer);
  return {
    today: today(),
    onTimeDeliveryRate: t.ordersPlanned ? t.delivered / t.ordersPlanned : 0,
    todayDelivered: t.delivered,
    todayPlanned: t.ordersPlanned,
    todayRevenue: t.revenue,
    activeSubscribers: new Set(db.subscriptions.filter((s) => s.status === 'active').map((s) => s.customerId)).size,
    lowBalanceCustomers: cust.filter((c) => c.dailySubscriptionCost > 0 && c.walletBalance < c.dailySubscriptionCost * db.settings.lowBalanceDays).length,
    openComplaints: db.complaints.filter((c) => c.status === 'open').length,
    tomorrowOrders: d.totalOrders,
    cutoffAt: d.cutoffAt,
    demandLocked: d.locked,
  };
});

// Products
on('GET', '/admin/products', () => db.products);
on('POST', '/admin/products', (_p, _q, b: ProductInput) => {
  if (!b.name?.trim() || !b.unit?.trim()) throw bad('Name and unit are required');
  if (!(b.price > 0)) throw bad('Price must be more than 0');
  const p: Product = { ...b, id: nid('p'), createdAt: toIstIso(now()) };
  db.products.push(p);
  return p;
});
on('PATCH', '/admin/products/:id', ({ id }, _q, b: Partial<ProductInput>) => {
  const p = db.products.find((x) => x.id === id);
  if (!p) throw notFound('Product');
  if (b.price !== undefined && !(b.price > 0)) throw bad('Price must be more than 0');
  Object.assign(p, b);
  return p;
});

// Customers
on('GET', '/admin/customers', (_p, q) => {
  const search = (q.get('search') ?? '').toLowerCase();
  const riderId = q.get('riderId');
  const low = q.get('lowBalance') === 'true';
  const page = Number(q.get('page') ?? 1);
  const pageSize = Number(q.get('pageSize') ?? 50);
  let list = db.customers.map(toCustomer);
  if (search) list = list.filter((c) => c.name.toLowerCase().includes(search) || c.phone.includes(search) || c.address.toLowerCase().includes(search));
  if (riderId) list = list.filter((c) => (riderId === 'none' ? !c.riderId : c.riderId === riderId));
  if (low) list = list.filter((c) => c.dailySubscriptionCost > 0 && c.walletBalance < c.dailySubscriptionCost * db.settings.lowBalanceDays);
  return { items: list.slice((page - 1) * pageSize, page * pageSize), total: list.length, page, pageSize };
});
on('GET', '/admin/customers/:id', ({ id }) => {
  const c = db.customers.find((x) => x.id === id);
  if (!c) throw notFound('Customer');
  return toCustomer(c);
});
on('GET', '/admin/customers/:id/wallet', ({ id }) =>
  db.walletEntries.filter((w) => w.customerId === id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
);
on('POST', '/admin/customers/:id/wallet/adjustments', ({ id }, _q, b: WalletAdjustmentRequest) => {
  const key = `wallet:${b.idempotencyKey}`;
  if (idempotent.has(key)) return idempotent.get(key);
  const c = db.customers.find((x) => x.id === id);
  if (!c) throw notFound('Customer');
  if (!b.reason?.trim()) throw bad('A reason is required');
  if (!(b.amount > 0)) throw bad('Amount must be more than 0');
  const signed = b.direction === 'credit' ? b.amount : -b.amount;
  if (c.walletBalance + signed < 0) throw bad('Debit is more than the wallet balance');
  c.walletBalance += signed;
  const e: WalletEntry = {
    id: nid('w'),
    customerId: id,
    type: b.direction,
    amount: signed,
    balanceAfter: c.walletBalance,
    description: b.direction === 'credit' ? 'Manual credit by admin' : 'Manual debit by admin',
    reason: b.reason.trim(),
    createdBy: 'admin',
    createdAt: toIstIso(now()),
  };
  db.walletEntries.push(e);
  idempotent.set(key, e);
  return e;
});

on('GET', '/admin/customers/:id/orders', ({ id }): CustomerOrder[] => {
  const c = db.customers.find((x) => x.id === id);
  if (!c) throw notFound('Customer');
  const rider = db.riders.find((r) => r.id === c.riderId)?.name ?? null;
  const subs = db.subscriptions.filter((s) => s.customerId === id);
  const out: CustomerOrder[] = [];
  for (let k = -7; k <= 2; k++) {
    const date = addDays(today(), k);
    const due = subs.filter((s) => db.isDue(s, date));
    const addOns = db.addOns.filter((a) => a.customerId === id && a.date === date);
    const items = [
      ...due.map((s) => ({ productName: s.productName, unit: s.unit, qty: s.quantity })),
      ...addOns.map((a) => {
        const p = db.products.find((x) => x.id === a.productId)!;
        return { productName: p.name, unit: p.unit, qty: a.qty, addOn: true };
      }),
    ];
    const amount =
      due.reduce((sum, s) => sum + db.products.find((p) => p.id === s.productId)!.price * s.quantity, 0) +
      addOns.reduce((sum, a) => sum + db.products.find((p) => p.id === a.productId)!.price * a.qty, 0);
    const orderId = `ord-${date}-${id}`;
    // Subscriptions left out of this order by a pause or skip, shown as a note
    const heldBack = subs.filter((s) => !due.includes(s) && date >= s.startDate && db.isDue({ ...s, pause: undefined, status: 'active' }, date) !== db.isDue(s, date));
    const heldNote = heldBack.map((s) => `${s.productName} ${s.unit} ${s.pause && date >= s.pause.from && date <= s.pause.to ? 'paused (vacation)' : 'skipped'}`).join(', ');
    if (items.length === 0) {
      // Not due: was it skipped or paused, or simply not a delivery day?
      const paused = subs.find((s) => s.pause && date >= s.pause.from && date <= s.pause.to);
      const skipped = subs.find((s) => db.skips.some((x) => x.subscriptionId === s.id && x.date === date));
      const base = paused ?? skipped;
      if (base && date >= base.startDate)
        out.push({ orderId, date, status: paused ? 'paused' : 'skipped', items: [{ productName: base.productName, unit: base.unit, qty: base.quantity }], amount: 0, charged: false, riderName: rider, note: paused ? `Vacation pause ${paused.pause!.from} to ${paused.pause!.to}` : 'Skipped by customer' });
      continue;
    }
    if (k > 0) {
      const sheet = demandFor(date);
      out.push({ orderId, date, status: sheet.locked ? 'locked' : 'scheduled', items, amount, charged: false, riderName: rider, note: [sheet.locked ? 'Locked at cutoff, packed for delivery' : `Can change until ${to12h(db.settings.orderCutoffTime)} the night before`, heldNote].filter(Boolean).join(' · ') });
    } else if (k === 0) {
      const stop = db.todayStops.find((s) => s.customerId === id);
      const st = stop ? stopState(stop) : { status: 'pending' as const };
      out.push({
        orderId, date, items, amount, riderName: rider,
        status: st.status === 'pending' ? 'pending' : st.status === 'delivered' ? 'delivered' : 'not_delivered',
        charged: st.status === 'delivered',
        markedAt: 'markedAt' in st ? st.markedAt : undefined,
        reason: 'reason' in st ? st.reason : undefined,
        proof: st.status === 'delivered' ? { kind: 'gps', lat: c.lat, lng: c.lng } : undefined,
      });
    } else {
      // Past: deterministic outcome, one miss in the week for some customers
      const missed = (Number(id.slice(1)) + k) % 9 === 0;
      const markedAt = toIstIso(istInstant(date, `05:${String(10 + (c.routeSequence ?? 1) * 4).padStart(2, '0')}`));
      out.push({
        orderId, date, items, riderName: rider,
        status: missed ? 'not_delivered' : 'delivered',
        amount, charged: !missed, markedAt,
        reason: missed ? 'customer_unavailable' : undefined,
        proof: missed ? undefined : k % 2 ? { kind: 'photo', photoUrl: 'https://placehold.co/320x240?text=Proof+of+delivery' } : { kind: 'gps', lat: c.lat, lng: c.lng },
      });
    }
  }
  return out.reverse();
});

// Riders
on('GET', '/admin/riders', () => db.riders.map(toRider));
on('POST', '/admin/riders', (_p, _q, b: RiderInput) => {
  if (!b.name?.trim() || !/^\d{10}$/.test(b.phone ?? '')) throw bad('Name and a 10 digit phone are required');
  if (db.riders.some((r) => r.phone === b.phone)) throw bad('A rider with this phone already exists');
  const r = { ...b, id: nid('r'), createdAt: toIstIso(now()) };
  db.riders.push(r);
  return toRider(r);
});
on('PATCH', '/admin/riders/:id', ({ id }, _q, b: Partial<RiderInput>) => {
  const r = db.riders.find((x) => x.id === id);
  if (!r) throw notFound('Rider');
  Object.assign(r, b);
  return toRider(r);
});
const routeOf = (riderId: string) => ({
  riderId,
  stops: db.customers
    .filter((c) => c.riderId === riderId)
    .sort((a, b) => (a.routeSequence ?? 0) - (b.routeSequence ?? 0))
    .map((c) => ({ customerId: c.id, customerName: c.name, address: c.address, area: c.area, sequence: c.routeSequence! })),
});
on('GET', '/admin/riders/:id/route', ({ id }) => {
  if (!db.riders.some((r) => r.id === id)) throw notFound('Rider');
  return routeOf(id);
});
on('PUT', '/admin/riders/:id/route', ({ id }, _q, b: AssignRouteRequest) => {
  if (!db.riders.some((r) => r.id === id)) throw notFound('Rider');
  // Customers dropped from this route become unassigned
  for (const c of db.customers) if (c.riderId === id && !b.customerIds.includes(c.id)) { c.riderId = null; c.routeSequence = null; }
  b.customerIds.forEach((cid, i) => {
    const c = db.customers.find((x) => x.id === cid);
    if (!c) throw notFound(`Customer ${cid}`);
    c.riderId = id;
    c.routeSequence = i + 1;
  });
  return routeOf(id);
});

// Demand
on('GET', '/admin/demand/tomorrow', () => demandFor(addDays(today(), 1)));

// Deliveries
on('GET', '/admin/deliveries/today', (): TodayStatus => {
  const lockoutAt = istInstant(today(), db.settings.riderLockoutTime);
  return { date: today(), lockoutAt: toIstIso(lockoutAt), locked: now() >= lockoutAt, routes: routeProgress() };
});
on('GET', '/admin/deliveries/today/:riderId', ({ riderId }): DeliveryStop[] =>
  db.todayStops
    .filter((s) => s.riderId === riderId)
    .sort((a, b) => a.sequence - b.sequence)
    .map((s) => {
      const c = db.customers.find((x) => x.id === s.customerId)!;
      return {
        orderId: s.orderId,
        customerName: c.name,
        address: c.address,
        sequence: s.sequence,
        items: db.subscriptions
          .filter((x) => x.customerId === c.id && db.isDue(x, today()))
          .map((x) => ({ productName: x.productName, unit: x.unit, qty: x.quantity })),
        ...stopState(s),
      };
    }),
);

// Settings
/** "20:00" -> "8:00 pm" */
function to12h(t: string) {
  const [h, m] = t.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
on('GET', '/admin/settings', () => db.settings);
on('PUT', '/admin/settings', (_p, _q, b: Partial<Settings>) => {
  for (const k of ['orderCutoffTime', 'riderLockoutTime', 'deliveryWindowStart'] as const)
    if (b[k] !== undefined && !HHMM.test(b[k]!)) throw bad(`${k} must be HH:mm`);
  const next = { ...db.settings, ...b, timezone: 'Asia/Kolkata' as const };
  if (next.deliveryWindowStart >= next.riderLockoutTime) throw bad('Rider lockout must be after the delivery window starts');
  if (next.orderCutoffTime <= next.riderLockoutTime) throw bad('Order cutoff must be later in the day than the rider lockout');
  Object.assign(db.settings, next);
  return db.settings;
});

// Offers
function validateOffer(b: Partial<OfferInput>) {
  if (b.startDate && b.endDate && b.endDate < b.startDate) throw bad('End date must be on or after the start date');
  if (b.usageLimitPerCustomer !== undefined && b.usageLimitPerCustomer < 1) throw bad('Usage limit must be at least 1');
  if (b.type === 'percent_off_recharge' && b.value !== undefined && (b.value < 1 || b.value > 100)) throw bad('Percent must be 1 to 100');
}
on('GET', '/admin/offers', () => db.offers);
on('POST', '/admin/offers', (_p, _q, b: OfferInput) => {
  validateOffer(b);
  if (db.offers.some((o) => o.code.toUpperCase() === b.code.toUpperCase())) throw bad('Offer code already exists');
  const o: Offer = { ...b, code: b.code.toUpperCase(), id: nid('o'), createdAt: toIstIso(now()) };
  db.offers.push(o);
  return o;
});
on('PATCH', '/admin/offers/:id', ({ id }, _q, b: Partial<OfferInput>) => {
  const o = db.offers.find((x) => x.id === id);
  if (!o) throw notFound('Offer');
  validateOffer({ ...o, ...b });
  Object.assign(o, b);
  return o;
});
on('GET', '/admin/offers/stats', (): OfferStats[] =>
  db.offers.map((o) => {
    const r = db.redemptions.filter((x) => x.offerId === o.id);
    return { offerId: o.id, customersUsed: new Set(r.map((x) => x.customerId)).size, totalRedemptions: r.length, totalDiscount: r.reduce((s, x) => s + x.discount, 0) };
  }),
);

// Complaints
on('GET', '/admin/complaints', (_p, q) => {
  const status = q.get('status');
  return db.complaints.filter((c) => !status || c.status === status).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
});
on('POST', '/admin/complaints/:id/resolution', ({ id }, _q, b: ResolveComplaintRequest) => {
  const key = `complaint:${b.idempotencyKey}`;
  if (idempotent.has(key)) return idempotent.get(key);
  const c = db.complaints.find((x) => x.id === id);
  if (!c) throw notFound('Complaint');
  if (c.status !== 'open') throw new HttpError(409, 'already_resolved', 'Complaint is already closed');
  if (!b.note?.trim()) throw bad('A note is required');
  if (b.action === 'refund') {
    if (!(b.refundAmount! > 0)) throw bad('Refund amount must be more than 0');
    const cust = db.customers.find((x) => x.id === c.customerId)!;
    cust.walletBalance += b.refundAmount!;
    db.walletEntries.push({
      id: nid('w'), customerId: cust.id, type: 'refund', amount: b.refundAmount!, balanceAfter: cust.walletBalance,
      description: `Refund for complaint on ${c.deliveryDate}`, reason: b.note, createdBy: 'admin', createdAt: toIstIso(now()),
    });
    c.refundAmount = b.refundAmount!;
  }
  c.status = b.action === 'refund' ? 'refunded' : 'resolved';
  c.resolutionNote = b.note;
  idempotent.set(key, c);
  return c;
});

// Reports
on('GET', '/admin/reports/daily', (_p, q): DailyReport[] => {
  const from = q.get('from') ?? '0000-00-00';
  const to = q.get('to') ?? '9999-99-99';
  return [
  ...db.history.filter((h) => h.date >= from && h.date <= to).map((h) => ({
    date: h.date, revenue: h.revenue, ordersPlanned: h.planned, delivered: h.delivered, notDelivered: h.notDelivered,
    skipped: h.skipped, notDeliveredRate: h.notDelivered / h.planned, discountsGiven: h.discounts,
  })),
  ...(today() >= from && today() <= to ? [todayReport()] : []),
  ];
});

// Finance
function windowTotals(from: string, to: string): FinanceTotals & { daily: FinanceDay[] } {
  const daily: FinanceDay[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const h = db.history.find((x) => x.date === d);
    const turnover = d === today() ? todayReport().revenue : h?.revenue ?? 0;
    const pays = db.payments.filter((p) => p.status === 'captured' && p.createdAt.slice(0, 10) === d);
    const refunds = db.complaints.filter((c) => c.refundAmount && c.createdAt.slice(0, 10) === d).reduce((s, c) => s + c.refundAmount!, 0);
    daily.push({
      date: d,
      turnover,
      collections: pays.reduce((s, p) => s + p.amount, 0),
      refunds,
      discounts: (h?.discounts ?? 0) + pays.reduce((s, p) => s + p.bonus, 0),
    });
  }
  const sum = (k: keyof Omit<FinanceDay, 'date'>) => daily.reduce((s, x) => s + x[k], 0);
  const deliveredOrders = daily.reduce((s, x) => s + (x.date === today() ? todayReport().delivered : db.history.find((h) => h.date === x.date)?.delivered ?? 0), 0);
  const turnover = sum('turnover');
  return { turnover, collections: sum('collections'), refunds: sum('refunds'), discounts: sum('discounts'), netRevenue: turnover - sum('refunds') - sum('discounts'), deliveredOrders, daily };
}
on('GET', '/admin/finance/summary', (_p, q): FinanceSummary => {
  const to = q.get('to') ?? today();
  const from = q.get('from') ?? addDays(to, -29);
  const len = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
  const cur = windowTotals(from, to);
  const { daily: _prevDaily, ...previous } = windowTotals(addDays(from, -len), addDays(from, -1));
  void _prevDaily;
  const { daily, ...current } = cur;
  const customers = db.customers.map(toCustomer);
  // Split turnover across products by their share of subscription value
  const weights = new Map<string, number>();
  for (const s of db.subscriptions) {
    const p = db.products.find((x) => x.id === s.productId)!;
    weights.set(p.id, (weights.get(p.id) ?? 0) + p.price * s.quantity);
  }
  const wTotal = [...weights.values()].reduce((a, b) => a + b, 0) || 1;
  const byProduct = [...weights.entries()].map(([pid, w]) => {
    const p = db.products.find((x) => x.id === pid)!;
    const t = Math.round((current.turnover * w) / wTotal / 100) * 100;
    return { productId: pid, productName: p.name, unit: p.unit, turnover: t, units: Math.round(t / p.price) };
  }).sort((a, b) => b.turnover - a.turnover);
  const pays = db.payments.filter((p) => p.createdAt.slice(0, 10) >= from && p.createdAt.slice(0, 10) <= to);
  const byMethod = (['upi', 'card', 'netbanking'] as const).map((m) => {
    const ok = pays.filter((p) => p.method === m && p.status === 'captured');
    return { method: m, amount: ok.reduce((s, p) => s + p.amount, 0), count: ok.length };
  });
  const manual = db.walletEntries.filter((w) => w.createdBy === 'admin' && w.createdAt.slice(0, 10) >= from && w.createdAt.slice(0, 10) <= to);
  return {
    from, to, current, previous, daily, byProduct, byMethod,
    walletFloat: customers.reduce((s, c) => s + c.walletBalance, 0),
    lowBalanceExposure: customers.filter((c) => c.dailySubscriptionCost > 0 && c.walletBalance < c.dailySubscriptionCost * db.settings.lowBalanceDays).reduce((s, c) => s + c.dailySubscriptionCost * 30, 0),
    avgOrderValue: current.deliveredOrders ? Math.round(current.turnover / current.deliveredOrders / 100) * 100 : 0,
    manualCredits: manual.filter((w) => w.amount > 0 && w.type === 'credit').reduce((s, w) => s + w.amount, 0),
    manualDebits: -manual.filter((w) => w.type === 'debit').reduce((s, w) => s + w.amount, 0),
    failedPayments: pays.filter((p) => p.status === 'failed').length,
  };
});
on('GET', '/admin/finance/payments', (_p, q): Payment[] => {
  const from = q.get('from') ?? '0000';
  const to = q.get('to') ?? '9999';
  const status = q.get('status');
  return db.payments
    .filter((p) => p.createdAt.slice(0, 10) >= from && p.createdAt.slice(0, 10) <= to && (!status || p.status === status))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
});

// ---------- dispatcher ----------
export async function mockRequest<T>(method: HttpMethod, fullPath: string, body: unknown): Promise<T> {
  await new Promise((r) => setTimeout(r, 150 + Math.random() * 250)); // network-ish latency
  const [path, qs = ''] = fullPath.split('?');
  for (const [m, re, keys, h] of routes) {
    const match = m === method && path.match(re);
    if (!match) continue;
    const params = Object.fromEntries(keys.map((k, i) => [k, decodeURIComponent(match[i + 1])]));
    // structuredClone so the UI can never mutate the "database" by reference
    return structuredClone(h(params, new URLSearchParams(qs), body)) as T;
  }
  throw new HttpError(404, 'no_route', `Mock has no route for ${method} ${path}`);
}
