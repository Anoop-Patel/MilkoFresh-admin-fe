/**
 * MOCK BACKEND. Answers the same method + path the real backend will serve.
 * Delete this folder once VITE_USE_MOCK=false works against the real API.
 */
import { HttpError, type HttpMethod } from '../client';
import { addDays, istDate, istInstant, toIstIso } from '../../lib/time';
import * as db from './data';
import type {
  AuditEvent,
  DemandForecast,
  ForecastLine,
  GrowthSettings,
  Milestone,
  MilestoneInput,
  ProofOfDelivery,
  RewardGrant,
  RiderLeaderboardRow,
  RiderShift,
  RiderSyncEvent,
  ScratchCard,
  SupportActionRequest,
  SupportActionResult,
  WastageDay,
  WastageReport,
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

/** Every admin change is recorded; the real backend writes this in the same transaction */
function audit(action: string, entity: AuditEvent['entity'], summary: string, changes?: AuditEvent['changes']) {
  db.auditEvents.push({ id: nid('au'), at: toIstIso(now()), actor: { type: 'admin', id: db.admin.id, name: db.admin.name }, action, entity, summary, changes });
}
/** Field-level diff of a patch, for the audit log */
function diff<T extends object>(before: T, patch: Partial<T>) {
  return (Object.keys(patch) as (keyof T)[])
    .filter((k) => JSON.stringify(before[k]) !== JSON.stringify(patch[k]))
    .map((k) => ({ field: String(k), from: before[k] as unknown, to: patch[k] as unknown }));
}

// ---------- derived views ----------
/** Highest loyalty level whose tenure and streak rules the customer meets */
function levelOf(c: db.MockCustomer): string | null {
  const tenure = Math.round((Date.parse(today()) - Date.parse(c.createdAt.slice(0, 10))) / 86_400_000);
  const ok = db.growth.levels.filter((l) => tenure >= l.minTenureDays && c.streakDays >= l.minStreakDays);
  return ok.sort((a, b) => b.minTenureDays - a.minTenureDays)[0]?.name ?? null;
}

function toCustomer(c: db.MockCustomer): Customer {
  const rider = db.riders.find((r) => r.id === c.riderId);
  return {
    ...c,
    level: levelOf(c),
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

// ---------- One model of a day's stops, used by shifts, sync log, leaderboard, wastage and order tracking ----------
interface DayStop {
  orderId: string;
  customerId: string;
  customerName: string;
  address: string;
  riderId: string;
  sequence: number;
  items: { productId: string; productName: string; unit: string; qty: number }[];
  amount: number;
  status: DeliveryStatus;
  reason?: NotDeliveredReason;
  markedAt?: string;
}
const priceOf = (productId: string) => db.products.find((p) => p.id === productId)!.price;
function dueItems(c: db.MockCustomer, date: string) {
  return [
    ...db.subscriptions.filter((s) => s.customerId === c.id && db.isDue(s, date)).map((s) => ({ productId: s.productId, productName: s.productName, unit: s.unit, qty: s.quantity })),
    ...db.addOns.filter((a) => a.customerId === c.id && a.date === date).map((a) => {
      const p = db.products.find((x) => x.id === a.productId)!;
      return { productId: p.id, productName: p.name, unit: p.unit, qty: a.qty };
    }),
  ];
}
const dayCache = new Map<string, DayStop[]>();
function stopsFor(date: string): DayStop[] {
  const t = today();
  if (date > t) return [];
  if (date < t && dayCache.has(date)) return dayCache.get(date)!;
  const k = Math.round((Date.parse(date) - Date.parse(t)) / 86_400_000);
  const start = istInstant(date, db.settings.deliveryWindowStart).getTime();
  const lockout = istInstant(date, db.settings.riderLockoutTime);
  const out: DayStop[] = [];
  for (const c of db.customers) {
    if (!c.riderId) continue;
    const items = dueItems(c, date);
    if (!items.length) continue;
    const base = {
      orderId: `ord-${date}-${c.id}`, customerId: c.id, customerName: c.name, address: c.address, riderId: c.riderId, sequence: c.routeSequence ?? 0,
      items, amount: items.reduce((s, i) => s + priceOf(i.productId) * i.qty, 0),
    };
    if (k === 0) {
      const ms = db.todayStops.find((s) => s.customerId === c.id);
      out.push({ ...base, ...(ms ? stopState(ms) : { status: 'pending' as const }) });
      continue;
    }
    // Past: deterministic. Riders are a little slower on some days; c17 sometimes misses the window.
    const slow = db.hash01(`${c.riderId}${date}`) * 50;
    const perStop = c.riderId === 'r1' ? 6 : 8;
    const lateC17 = c.id === 'c17' && (k === -1 || db.hash01(`c17${date}`) < 0.25);
    const missed = (Number(c.id.slice(1)) + k) % 9 === 0;
    if (lateC17) out.push({ ...base, status: 'not_delivered', reason: 'missed_delivery_window', markedAt: toIstIso(lockout) });
    else out.push({
      ...base,
      status: missed ? 'not_delivered' : 'delivered',
      reason: missed ? 'customer_unavailable' : undefined,
      markedAt: toIstIso(new Date(start + (base.sequence * perStop + slow) * 60_000)),
    });
  }
  out.sort((a, b) => a.riderId.localeCompare(b.riderId) || a.sequence - b.sequence);
  if (date < t) dayCache.set(date, out);
  return out;
}

/** What the rider app recorded at a stop: proof, bottles, cash */
function stopExtras(st: DayStop) {
  const c = db.customers.find((x) => x.id === st.customerId)!;
  const h = db.hash01(st.orderId);
  const bottlesDue = st.items.filter((i) => db.products.find((p) => p.id === i.productId)?.returnableBottle).reduce((s, i) => s + i.qty, 0);
  const cod = c.paymentMode === 'cod';
  if (st.status !== 'delivered')
    // Not delivered = not charged, and no bottles swapped
    return { bottlesDue: 0, bottlesCollected: 0, cashDue: 0, cashCollected: 0, syncedOffline: false, proof: undefined };
  const proof: ProofOfDelivery = h < 0.5
    ? { kind: 'photo', photoUrl: 'https://placehold.co/320x240?text=Proof+of+delivery', capturedAt: st.markedAt }
    : { kind: 'gps', lat: c.lat, lng: c.lng, accuracyM: 4 + Math.round(h * 20), capturedAt: st.markedAt };
  return {
    bottlesDue,
    bottlesCollected: db.hash01(`${st.orderId}b`) < 0.2 ? Math.max(0, bottlesDue - 1) : bottlesDue,
    cashDue: cod ? st.amount : 0,
    cashCollected: cod ? (db.hash01(`${st.orderId}c`) < 0.15 ? 0 : st.amount) : 0,
    syncedOffline: db.hash01(`${st.orderId}o`) < 0.2,
    proof,
  };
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
  audit('product.create', { type: 'product', id: p.id, label: `${p.name} ${p.unit}` }, `Added ${p.name} ${p.unit} at ₹${p.price / 100}`);
  return p;
});
on('PATCH', '/admin/products/:id', ({ id }, _q, b: Partial<ProductInput>) => {
  const p = db.products.find((x) => x.id === id);
  if (!p) throw notFound('Product');
  if (b.price !== undefined && !(b.price > 0)) throw bad('Price must be more than 0');
  const changes = diff(p, b);
  Object.assign(p, b);
  if (changes.length) audit('product.update', { type: 'product', id: p.id, label: `${p.name} ${p.unit}` }, `Updated ${p.name} ${p.unit}: ${changes.map((c) => c.field).join(', ')}`, changes);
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
  audit(`wallet.${b.direction}`, { type: 'customer', id, label: c.name }, `Manual ${b.direction} of ₹${b.amount / 100}: ${e.reason}`, [{ field: 'walletBalance', from: c.walletBalance - signed, to: c.walletBalance }]);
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
    const heldBack = subs.filter((s) => !due.includes(s) && date >= s.startDate && (db.skips.some((k) => k.subscriptionId === s.id && k.date === date) || db.isDue({ ...s, pause: undefined, status: 'active' }, date) !== db.isDue(s, date)));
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
        proof: (() => { const ds = stopsFor(date).find((x) => x.customerId === id); return ds ? stopExtras(ds).proof : undefined; })(),
      });
    } else {
      // Past: same deterministic day model the rider screens use
      const st = stopsFor(date).find((x) => x.customerId === id);
      if (!st) continue;
      const ok = st.status === 'delivered';
      out.push({
        orderId, date, items, riderName: rider, amount,
        status: ok ? 'delivered' : 'not_delivered',
        charged: ok, markedAt: st.markedAt, reason: st.reason,
        proof: stopExtras(st).proof,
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
  const r = db.riders.find((x) => x.id === id)!;
  audit('route.assign', { type: 'rider', id, label: r.name }, `Set ${r.routeName} route to ${b.customerIds.length} stops`);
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
      const st = stopsFor(today()).find((x) => x.orderId === s.orderId)!;
      const { bottlesDue: _b, ...extra } = stopExtras(st);
      void _b;
      return {
        orderId: s.orderId,
        customerId: c.id,
        customerName: c.name,
        address: c.address,
        sequence: s.sequence,
        items: st.items.map(({ productName, unit, qty }) => ({ productName, unit, qty })),
        ...stopState(s),
        ...extra,
        cashDue: extra.cashDue || undefined,
        cashCollected: extra.cashDue ? extra.cashCollected : undefined,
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
  if (b.offlineSyncGraceMinutes !== undefined && !(b.offlineSyncGraceMinutes >= 0 && b.offlineSyncGraceMinutes <= 120)) throw bad('Offline sync grace must be 0 to 120 minutes');
  if (b.procurementBufferPct !== undefined && !(b.procurementBufferPct >= 0 && b.procurementBufferPct <= 50)) throw bad('Procurement buffer must be 0 to 50%');
  if (b.festivals?.some((f) => !/^\d{4}-\d{2}-\d{2}$/.test(f.date) || !f.name.trim())) throw bad('Every festival needs a date and a name');
  const next = { ...db.settings, ...b, timezone: 'Asia/Kolkata' as const };
  if (next.deliveryWindowStart >= next.riderLockoutTime) throw bad('Rider lockout must be after the delivery window starts');
  if (next.orderCutoffTime <= next.riderLockoutTime) throw bad('Order cutoff must be later in the day than the rider lockout');
  const changes = diff(db.settings, next);
  Object.assign(db.settings, next);
  if (changes.length) audit('settings.update', { type: 'settings', id: 'settings', label: 'Operations settings' }, `Changed ${changes.map((c) => c.field).join(', ')}`, changes);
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
  audit('offer.create', { type: 'offer', id: o.id, label: o.code }, `Created offer ${o.code}`);
  return o;
});
on('PATCH', '/admin/offers/:id', ({ id }, _q, b: Partial<OfferInput>) => {
  const o = db.offers.find((x) => x.id === id);
  if (!o) throw notFound('Offer');
  validateOffer({ ...o, ...b });
  const changes = diff(o, b);
  Object.assign(o, b);
  if (changes.length) audit('offer.update', { type: 'offer', id: o.id, label: o.code }, `Updated offer ${o.code}`, changes);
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
  audit(b.action === 'refund' ? 'complaint.refund' : 'complaint.resolve', { type: 'complaint', id: c.id, label: `Complaint from ${c.customerName}` }, b.action === 'refund' ? `Refunded ₹${b.refundAmount! / 100} to wallet: ${b.note}` : `Resolved: ${b.note}`, [{ field: 'status', from: 'open', to: c.status }]);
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

// ---------- 2. Milestones and rewards ----------
/** Grants up to today, derived once from each customer's current streak */
const grants: RewardGrant[] = db.customers.flatMap((c) =>
  db.milestones
    .filter((m) => c.streakDays >= m.streakDays)
    .map((m) => {
      const p = m.rewardProductId ? db.products.find((x) => x.id === m.rewardProductId) : undefined;
      return {
        id: `g-${c.id}-${m.id}`, customerId: c.id, customerName: c.name, milestoneId: m.id, badge: m.badge, streakDays: m.streakDays,
        rewardKind: m.rewardKind, value: m.rewardKind === 'wallet_credit' ? m.rewardAmount : (p?.price ?? 0) * (m.rewardQty ?? 1),
        productName: p ? `${p.name} ${p.unit}` : undefined,
        grantedAt: toIstIso(istInstant(addDays(today(), -(c.streakDays - m.streakDays)), '06:30')),
      };
    }),
).sort((a, b) => b.grantedAt.localeCompare(a.grantedAt));

function validateMilestone(b: Partial<MilestoneInput>, selfId?: string) {
  if (b.streakDays !== undefined && !(Number.isInteger(b.streakDays) && b.streakDays >= 2 && b.streakDays <= 365)) throw bad('Streak days must be a whole number from 2 to 365');
  if (b.streakDays !== undefined && db.milestones.some((m) => m.id !== selfId && m.streakDays === b.streakDays)) throw bad('Another milestone already uses this streak length');
  if (b.badge !== undefined && !b.badge.trim()) throw bad('Badge name is required');
  if (b.rewardKind === 'wallet_credit' && !(b.rewardAmount! > 0 && b.rewardAmount! <= 50000)) throw bad('Credit must be between ₹1 and ₹500');
  if (b.rewardKind === 'free_addon' && (!b.rewardProductId || !(b.rewardQty! >= 1))) throw bad('Pick a product and quantity for the free add-on');
}
on('GET', '/admin/milestones', () => [...db.milestones].sort((a, b) => a.streakDays - b.streakDays));
on('POST', '/admin/milestones', (_p, _q, b: MilestoneInput) => {
  validateMilestone(b);
  const m: Milestone = { ...b, id: nid('m') };
  db.milestones.push(m);
  audit('milestone.create', { type: 'milestone', id: m.id, label: m.badge }, `Added milestone “${m.badge}” at ${m.streakDays} days`);
  return m;
});
on('PATCH', '/admin/milestones/:id', ({ id }, _q, b: Partial<MilestoneInput>) => {
  const m = db.milestones.find((x) => x.id === id);
  if (!m) throw notFound('Milestone');
  validateMilestone({ ...m, ...b }, id);
  const changes = diff(m, b);
  Object.assign(m, b);
  if (changes.length) audit('milestone.update', { type: 'milestone', id, label: m.badge }, `Updated milestone “${m.badge}”`, changes);
  return m;
});
on('GET', '/admin/rewards', (_p, q) => {
  const from = q.get('from') ?? '0000';
  const to = q.get('to') ?? '9999';
  return grants.filter((g) => g.grantedAt.slice(0, 10) >= from && g.grantedAt.slice(0, 10) <= to);
});
on('GET', '/admin/customers/:id/rewards', ({ id }) => grants.filter((g) => g.customerId === id));

// ---------- 3. Rider offline sync log ----------
function syncEventsFor(date: string): RiderSyncEvent[] {
  const lockout = istInstant(date, db.settings.riderLockoutTime).getTime();
  const grace = db.settings.offlineSyncGraceMinutes * 60_000;
  const events: RiderSyncEvent[] = [];
  let dupDone = false;
  for (const st of stopsFor(date)) {
    if (!st.markedAt) continue;
    const rider = db.riders.find((r) => r.id === st.riderId)!;
    const h = db.hash01(`${st.orderId}s`);
    const base = { riderId: rider.id, riderName: rider.name, orderId: st.orderId, customerName: st.customerName };
    if (st.reason === 'missed_delivery_window') {
      // The rider tapped "delivered" offline just before lockout, but the phone reached signal after the grace period
      const device = lockout - 8 * 60_000;
      const received = lockout + grace + 11 * 60_000;
      events.push({ ...base, id: `se-${st.orderId}`, actionId: `act-${st.orderId}`, action: 'delivered', deviceTime: toIstIso(new Date(device)), receivedAt: toIstIso(new Date(received)), correctedTime: toIstIso(new Date(device)), clockSkewSeconds: 0, queuedOffline: true, decision: 'rejected_late', reason: `Reached the server ${Math.round((received - lockout) / 60_000)} min after lockout; grace is ${db.settings.offlineSyncGraceMinutes} min. Stop stays not delivered and is not charged.` });
      continue;
    }
    const marked = Date.parse(st.markedAt);
    const offline = stopExtras(st).syncedOffline;
    // Some phones run fast or slow; the server corrects using the offset seen on the phone's last online request
    const skew = h < 0.25 ? Math.round((h - 0.125) * 4800) : Math.round((h - 0.5) * 6);
    const received = offline ? marked + (6 + h * 30) * 60_000 : marked + 2_000;
    const decision = received <= lockout ? 'accepted' : received <= lockout + grace ? 'accepted_late' : 'rejected_late';
    const ev: RiderSyncEvent = {
      ...base, id: `se-${st.orderId}`, actionId: `act-${st.orderId}`, action: st.status === 'delivered' ? 'delivered' : 'not_delivered',
      deviceTime: toIstIso(new Date(marked + skew * 1000)), receivedAt: toIstIso(new Date(received)), correctedTime: st.markedAt,
      clockSkewSeconds: skew, queuedOffline: offline, decision,
      reason: decision === 'accepted_late'
        ? `Captured before lockout, synced ${Math.round((received - lockout) / 60_000)} min after it, inside the ${db.settings.offlineSyncGraceMinutes} min grace`
        : decision === 'rejected_late'
          ? `Synced ${Math.round((received - lockout) / 60_000)} min after lockout, outside the ${db.settings.offlineSyncGraceMinutes} min grace`
          : Math.abs(skew) > 60 ? `Phone clock ${skew > 0 ? 'ahead' : 'behind'} by ${Math.round(Math.abs(skew) / 60)} min; time corrected` : offline ? 'Queued offline, synced before lockout' : 'Online',
    };
    events.push(ev);
    if (offline && !dupDone) {
      dupDone = true; // the phone retried after a timeout: same action id, applied once
      events.push({ ...ev, id: `${ev.id}-dup`, receivedAt: toIstIso(new Date(received + 45_000)), decision: 'duplicate', reason: 'Same action id already applied; returned the first result, nothing changed' });
    }
  }
  const t = now().getTime();
  return events.filter((e) => Date.parse(e.receivedAt) <= t).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
}
on('GET', '/admin/sync-events', (_p, q) => {
  const date = q.get('date') ?? today();
  const decision = q.get('decision');
  return syncEventsFor(date).filter((e) => !decision || e.decision === decision);
});

// ---------- 5 & 6. Shifts and leaderboard ----------
function shiftsFor(date: string): RiderShift[] {
  const lockout = istInstant(date, db.settings.riderLockoutTime).getTime();
  return db.riders.filter((r) => r.isActive).map((r) => {
    const stops = stopsFor(date).filter((s) => s.riderId === r.id);
    const x = stops.map(stopExtras);
    const worked = stops.filter((s) => s.markedAt && s.reason !== 'missed_delivery_window').map((s) => s.markedAt!).sort();
    const pending = stops.filter((s) => s.status === 'pending').length;
    const finishedAt = pending === 0 && worked.length ? worked.at(-1)! : null;
    return {
      riderId: r.id, riderName: r.name, routeName: r.routeName, date,
      stops: stops.length,
      delivered: stops.filter((s) => s.status === 'delivered').length,
      notDelivered: stops.filter((s) => s.status === 'not_delivered').length,
      pending,
      codDue: x.reduce((s, e) => s + e.cashDue, 0),
      codCollected: x.reduce((s, e) => s + e.cashCollected, 0),
      bottlesDue: x.reduce((s, e) => s + e.bottlesDue, 0),
      bottlesCollected: x.reduce((s, e) => s + e.bottlesCollected, 0),
      startedAt: worked[0] ?? null,
      finishedAt,
      minutesBeforeLockout: finishedAt ? Math.round((lockout - Date.parse(finishedAt)) / 60_000) : null,
    };
  });
}
on('GET', '/admin/riders/shifts', (_p, q) => shiftsFor(q.get('date') ?? today()));
on('GET', '/admin/riders/leaderboard', (_p, q): RiderLeaderboardRow[] => {
  const days = Math.min(90, Number(q.get('days') ?? 30));
  const per = new Map<string, RiderShift[]>();
  for (let k = days - 1; k >= 0; k--)
    for (const s of shiftsFor(addDays(today(), -k))) if (s.stops && s.finishedAt) per.set(s.riderId, [...(per.get(s.riderId) ?? []), s]);
  const rows = [...per.entries()].map(([riderId, shifts]) => {
    const early = (s: RiderShift) => (s.minutesBeforeLockout ?? 0) >= 15;
    let streak = 0;
    for (let i = shifts.length - 1; i >= 0 && early(shifts[i]); i--) streak++;
    const stops = shifts.reduce((a, s) => a + s.stops, 0);
    return {
      rank: 0, riderId, riderName: shifts[0].riderName, routeName: shifts[0].routeName,
      daysWorked: shifts.length,
      earlyFinishDays: shifts.filter(early).length,
      avgMinutesBeforeLockout: Math.round(shifts.reduce((a, s) => a + (s.minutesBeforeLockout ?? 0), 0) / shifts.length),
      deliveryRate: stops ? shifts.reduce((a, s) => a + s.delivered, 0) / stops : 0,
      streak,
    };
  });
  rows.sort((a, b) => b.earlyFinishDays - a.earlyFinishDays || b.avgMinutesBeforeLockout - a.avgMinutesBeforeLockout);
  return rows.map((r, i) => ({ ...r, rank: i + 1 }));
});

// ---------- 7. Wastage ----------
on('GET', '/admin/reports/wastage', (_p, q): WastageReport => {
  const to = q.get('to') ?? addDays(today(), -1);
  const from = q.get('from') ?? addDays(to, -29);
  const UNITS_PER_ORDER = 1.3;
  const AVG_UNIT_PRICE = 4200;
  const buffer = 1 + db.settings.procurementBufferPct / 100;
  const hist = db.history.filter((h) => h.date >= from && h.date <= to);
  const days: WastageDay[] = hist.map((h) => {
    const packedUnits = Math.ceil(h.planned * UNITS_PER_ORDER * buffer);
    const deliveredUnits = Math.round(h.delivered * UNITS_PER_ORDER);
    const returnedUnits = packedUnits - deliveredUnits;
    const recoveredUnits = Math.round(returnedUnits * (0.3 + db.hash01(h.date) * 0.3));
    const wastedUnits = returnedUnits - recoveredUnits;
    return { date: h.date, packedUnits, deliveredUnits, returnedUnits, recoveredUnits, wastedUnits, wastedValue: wastedUnits * AVG_UNIT_PRICE };
  });
  const packed = days.reduce((s, d) => s + d.packedUnits, 0);
  const wasted = days.reduce((s, d) => s + d.wastedUnits, 0);
  // Split by share of subscribed units; curd spoils faster than milk in this dummy data
  const weights = new Map<string, number>();
  for (const s of db.subscriptions) weights.set(s.productId, (weights.get(s.productId) ?? 0) + s.quantity);
  const wt = [...weights.values()].reduce((a, b) => a + b, 0) || 1;
  const byProduct = [...weights.entries()].map(([pid, w]) => {
    const p = db.products.find((x) => x.id === pid)!;
    const pk = Math.round((packed * w) / wt);
    const ws = Math.round(((wasted * w) / wt) * (p.category === 'curd' ? 1.4 : 0.9));
    return { productId: pid, productName: p.name, unit: p.unit, packed: pk, wasted: ws, wasteRate: pk ? ws / pk : 0 };
  }).sort((a, b) => b.wasted - a.wasted);
  const ndUnits = Math.round(hist.reduce((s, h) => s + h.notDelivered, 0) * UNITS_PER_ORDER);
  const split: [NotDeliveredReason, number][] = [['customer_unavailable', 0.45], ['gate_locked', 0.25], ['missed_delivery_window', 0.2], ['address_not_found', 0.1]];
  return {
    from, to, days, byProduct,
    byReason: split.map(([reason, share]) => ({ reason, units: Math.round(ndUnits * share) })),
    totals: { packed, wasted, wastedValue: wasted * AVG_UNIT_PRICE, wasteRate: packed ? wasted / packed : 0 },
  };
});

// ---------- 8. Support actions on behalf of a customer ----------
/** Quantity changes made after the cutoff wait until their effective date */
const pendingQty: { subscriptionId: string; quantity: number; from: string }[] = [];
function applyPendingQty() {
  for (let i = pendingQty.length - 1; i >= 0; i--) {
    const c = pendingQty[i];
    if (today() >= c.from) {
      const s = db.subscriptions.find((x) => x.id === c.subscriptionId);
      if (s) s.quantity = c.quantity;
      pendingQty.splice(i, 1);
    }
  }
}
on('POST', '/admin/customers/:id/actions', ({ id }, _q, b: SupportActionRequest): SupportActionResult => {
  const key = `support:${b.idempotencyKey}`;
  if (idempotent.has(key)) return idempotent.get(key) as SupportActionResult;
  const c = db.customers.find((x) => x.id === id);
  if (!c) throw notFound('Customer');
  if (!b.reason?.trim()) throw bad('A reason is required');
  const tomorrow = addDays(today(), 1);
  const afterCutoff = demandFor(tomorrow).locked;
  const effectiveDate = afterCutoff ? addDays(today(), 2) : tomorrow;
  const a = b.action;
  const sub = 'subscriptionId' in a ? db.subscriptions.find((s) => s.id === a.subscriptionId && s.customerId === id) : undefined;
  if ('subscriptionId' in a && !sub) throw notFound('Subscription');
  const label = sub ? `${sub.productName} ${sub.unit}` : '';
  let message = '';
  let changes: AuditEvent['changes'];
  switch (a.type) {
    case 'skip_tomorrow': {
      if (afterCutoff) throw new HttpError(409, 'after_cutoff', `Tomorrow is locked since ${to12h(db.settings.orderCutoffTime)}. Pause from the day after instead, or refund to the wallet after delivery.`);
      if (!db.isDue(sub!, tomorrow)) throw bad(`${label} is not due tomorrow`);
      db.skips.push({ subscriptionId: sub!.id, date: tomorrow });
      message = `${label} skipped for ${tomorrow}. Not charged.`;
      break;
    }
    case 'pause': {
      if (a.from < effectiveDate) throw bad(`Pause can start ${effectiveDate} at the earliest`);
      if (a.to < a.from) throw bad('Pause end must be on or after its start');
      changes = [{ field: 'pause', from: sub!.pause ?? null, to: { from: a.from, to: a.to } }];
      sub!.pause = { from: a.from, to: a.to };
      sub!.status = 'paused';
      message = `${label} paused ${a.from} to ${a.to}.`;
      break;
    }
    case 'resume': {
      if (!sub!.pause && sub!.status !== 'paused') throw bad(`${label} is not paused`);
      changes = [{ field: 'pause', from: sub!.pause ?? null, to: null }];
      // Days already locked keep the pause
      if (sub!.pause && sub!.pause.from < effectiveDate && sub!.pause.to >= effectiveDate) sub!.pause = { from: sub!.pause.from, to: addDays(effectiveDate, -1) };
      else if (sub!.pause && sub!.pause.from >= effectiveDate) sub!.pause = undefined;
      sub!.status = 'active';
      message = `${label} resumes from ${effectiveDate}.`;
      break;
    }
    case 'change_quantity': {
      if (!(Number.isInteger(a.quantity) && a.quantity >= 1 && a.quantity <= 10)) throw bad('Quantity must be 1 to 10');
      changes = [{ field: 'quantity', from: sub!.quantity, to: a.quantity }];
      message = `${label} quantity ${sub!.quantity} → ${a.quantity} from ${effectiveDate}.`;
      if (afterCutoff) pendingQty.push({ subscriptionId: sub!.id, quantity: a.quantity, from: effectiveDate });
      else sub!.quantity = a.quantity;
      break;
    }
    case 'add_on': {
      const p = db.products.find((x) => x.id === a.productId && x.isActive);
      if (!p) throw bad('Pick an active product');
      if (!(Number.isInteger(a.qty) && a.qty >= 1 && a.qty <= 10)) throw bad('Quantity must be 1 to 10');
      db.addOns.push({ customerId: id, productId: p.id, qty: a.qty, date: effectiveDate });
      message = `Added ${a.qty} × ${p.name} ${p.unit} on ${effectiveDate} (₹${(p.price * a.qty) / 100}, charged on delivery).`;
      break;
    }
  }
  const result = { effectiveDate, afterCutoff, message };
  idempotent.set(key, result);
  audit(`support.${a.type}`, { type: 'customer', id, label: c.name }, `${message} Reason: ${b.reason.trim()}`, changes);
  return result;
});

// ---------- 9. Demand forecast ----------
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
on('GET', '/admin/demand/forecast', (_p, q): DemandForecast => {
  const date = q.get('date') ?? addDays(today(), 1);
  if (date <= today()) throw bad('Forecast is for a future delivery date');
  const sheet = demandFor(date);
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
  const festival = db.settings.festivals.find((f) => f.date === date) ?? null;
  const bufferPct = db.settings.procurementBufferPct;
  // Same-weekday history: how many add-ons usually arrive late, and how many skips
  const sameDay = db.history.filter((h) => new Date(`${h.date}T00:00:00Z`).getUTCDay() === dow).slice(-6);
  const avgSkipRate = sameDay.length ? sameDay.reduce((s, h) => s + h.skipped / h.planned, 0) / sameDay.length : 0.03;
  const weekendBoost = dow === 0 || dow === 6 ? 1.5 : 1;
  const ids = new Set([...sheet.lines.map((l) => l.productId), ...db.products.filter((p) => p.isActive && ['curd', 'paneer'].includes(p.category)).map((p) => p.id)]);
  const lines: ForecastLine[] = [...ids].map((pid) => {
    const p = db.products.find((x) => x.id === pid)!;
    const l = sheet.lines.find((x) => x.productId === pid);
    const committed = l?.totalQty ?? 0;
    const expectedLateAddOns = sheet.locked ? 0 : Math.round((p.category === 'curd' ? 1 : 0.5) * weekendBoost * (0.5 + db.hash01(pid + date)));
    const newSignups = db.subscriptions.filter((s) => s.productId === pid && s.startDate === date).reduce((a, s) => a + s.quantity, 0);
    const expectedSkips = sheet.locked ? 0 : Math.round(committed * avgSkipRate);
    const base = committed + expectedLateAddOns + newSignups - expectedSkips;
    const festivalAdjustment = festival ? Math.round((base * festival.upliftPct) / 100) : 0;
    const forecast = Math.max(0, base + festivalAdjustment);
    return { productId: pid, productName: p.name, unit: p.unit, committed, expectedLateAddOns, newSignups, expectedSkips, festivalAdjustment, forecast, recommendedProcure: Math.ceil(forecast * (1 + bufferPct / 100)) };
  }).filter((l) => l.forecast > 0 || l.committed > 0).sort((a, b) => a.productId.localeCompare(b.productId));
  const notes = [
    sheet.locked ? 'Orders are locked. Only the buffer is added.' : `Orders are open until ${to12h(db.settings.orderCutoffTime)} the night before; late add-ons and skips are estimated from the last ${sameDay.length} ${WEEKDAYS[dow]}s.`,
    dow === 0 || dow === 6 ? 'Weekend: add-ons usually run about 50% higher.' : '',
    festival ? `${festival.name}: ${festival.upliftPct > 0 ? '+' : ''}${festival.upliftPct}% applied.` : '',
    `Buffer of ${bufferPct}% on top for breakage and late changes.`,
  ].filter(Boolean);
  return { deliveryDate: date, weekday: WEEKDAYS[dow], locked: sheet.locked, festival, bufferPct, lines, notes };
});

// ---------- 10. Growth ----------
on('GET', '/admin/growth/settings', () => db.growth);
on('PUT', '/admin/growth/settings', (_p, _q, b: GrowthSettings) => {
  if (b.referral.referrerCredit < 0 || b.referral.refereeCredit < 0) throw bad('Referral credits cannot be negative');
  if (b.referral.referrerCredit > 50000 || b.referral.refereeCredit > 50000) throw bad('Referral credits are capped at ₹500');
  if (!(b.referral.maxPerReferrer >= 1)) throw bad('Max referrals per customer must be at least 1');
  if (b.levels.some((l) => !l.name.trim() || l.minTenureDays < 0 || l.minStreakDays < 0 || l.cashbackPct < 0 || l.cashbackPct > 10)) throw bad('Each level needs a name, rules of 0 or more and cashback of 0 to 10%');
  if (new Set(b.levels.map((l) => l.name.toLowerCase())).size !== b.levels.length) throw bad('Level names must be different');
  if (b.scratchCard.prizes.length === 0 || b.scratchCard.prizes.some((p) => !p.label.trim() || p.amount < 0 || !(p.weight > 0))) throw bad('Each prize needs a label, an amount and a weight above 0');
  if (b.scratchCard.minRecharge < 0 || b.scratchCard.monthlyBudget < 0) throw bad('Amounts cannot be negative');
  const changes = diff(db.growth, b);
  Object.assign(db.growth, structuredClone(b));
  if (changes.length) audit('growth.update', { type: 'settings', id: 'growth', label: 'Referrals, levels and scratch cards' }, `Changed ${changes.map((c) => c.field).join(', ')}`, changes);
  return db.growth;
});
on('GET', '/admin/growth/referrals', (_p, q) => {
  const status = q.get('status');
  return db.referrals.filter((r) => !status || r.status === status).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
});
on('GET', '/admin/growth/scratch-cards', (): ScratchCard[] => {
  const since = addDays(today(), -30);
  const prizes = db.growth.scratchCard.prizes;
  const total = prizes.reduce((s, p) => s + p.weight, 0);
  return db.payments
    .filter((p) => p.status === 'captured' && p.amount >= db.growth.scratchCard.minRecharge && p.createdAt.slice(0, 10) >= since)
    .map((p) => {
      let r = db.hash01(p.id) * total;
      const prize = prizes.find((x) => (r -= x.weight) < 0) ?? prizes[0];
      return { id: `sc-${p.id}`, customerId: p.customerId, customerName: p.customerName, paymentId: p.id, prize: prize.label, amount: prize.amount, scratched: db.hash01(`${p.id}s`) < 0.8, createdAt: p.createdAt };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
});

// ---------- 11. Audit log ----------
on('GET', '/admin/audit', (_p, q) => {
  const actor = q.get('actorType');
  const et = q.get('entityType');
  const eid = q.get('entityId');
  const from = q.get('from') ?? '0000';
  const to = q.get('to') ?? '9999';
  return db.auditEvents
    .filter((e) => (!actor || e.actor.type === actor) && (!et || e.entity.type === et) && (!eid || e.entity.id === eid) && e.at.slice(0, 10) >= from && e.at.slice(0, 10) <= to)
    .sort((a, b) => b.at.localeCompare(a.at));
});

// ---------- dispatcher ----------
export async function mockRequest<T>(method: HttpMethod, fullPath: string, body: unknown): Promise<T> {
  await new Promise((r) => setTimeout(r, 150 + Math.random() * 250)); // network-ish latency
  applyPendingQty();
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
