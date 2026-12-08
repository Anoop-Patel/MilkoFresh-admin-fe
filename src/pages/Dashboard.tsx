import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle, BadgeIndianRupee, Banknote, CalendarClock, PiggyBank, ReceiptIndianRupee, ChevronRight, ClipboardList, CornerDownLeft, Flame, Inbox, IndianRupee, ListChecks, MessageSquareWarning,
  PieChart, Tag, Trophy, Truck, XCircle,
} from 'lucide-react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { authApi, financeApi, complaintsApi, customersApi, dashboardApi, deliveriesApi, demandApi, reportsApi } from '../api';
import type { DailyReport } from '../api/types';
import { CHART, ChartCard, FlowMap, Legend, RangeToggle, Sparkline, TrendPill } from '../components/charts';
import { Avatar, Badge, Card, ErrorBox, IconTile, Spinner, Table, Td, cx, type Icon } from '../components/ui';
import { ALL_PAGES } from '../lib/nav';
import { pct, rupees } from '../lib/format';
import { addDays, countdown, fmtDate, fmtTime, istDate } from '../lib/time';
import { useNow } from '../lib/useNow';

const RANGES = { '7D': 7, '14D': 14, '30D': 30 } as const;
type Range = keyof typeof RANGES;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const kfmt = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}K` : String(Math.round(n)));

export function DashboardPage() {
  const now = useNow(30_000);
  const [range, setRange] = useState<Range>('7D');
  const days = RANGES[range];
  const today = istDate();

  const summary = useQuery({ queryKey: ['dashboard'], queryFn: dashboardApi.summary, refetchInterval: 30_000 });
  // Two windows: the selected one and the one before it, for the trend %
  const reports = useQuery({ queryKey: ['reports', addDays(today, -(2 * days - 1)), today], queryFn: () => reportsApi.daily(addDays(today, -(2 * days - 1)), today) });
  const history = useQuery({ queryKey: ['reports', addDays(today, -59), today], queryFn: () => reportsApi.daily(addDays(today, -59), today) });
  const routes = useQuery({ queryKey: ['deliveries', 'today'], queryFn: deliveriesApi.today, refetchInterval: 15_000 });
  const demand = useQuery({ queryKey: ['demand', 'tomorrow'], queryFn: demandApi.tomorrow, refetchInterval: 30_000 });
  const customers = useQuery({ queryKey: ['customers', 'all'], queryFn: () => customersApi.list({ pageSize: 500 }) });

  if (summary.isPending) return <Spinner />;
  if (summary.isError) return <ErrorBox error={summary.error} />;
  const d = summary.data;

  return (
    <div className="-m-6 min-h-full bg-[radial-gradient(ellipse_at_top_left,var(--color-brand-50),transparent_45%)] p-6">
      {/* Row 1: hero + snapshot | action queue */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="min-w-0 space-y-5">
          <Hero cutoffLabel={d.demandLocked ? `Tomorrow's orders locked at ${fmtTime(d.cutoffAt)}` : `Orders lock in ${countdown(d.cutoffAt, now)}`} />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <PieChart className="size-5 text-brand-600" /> Business snapshot
            </div>
            <RangeToggle options={Object.keys(RANGES) as Range[]} value={range} onChange={setRange} />
          </div>
          <Snapshot reports={reports.data} days={days} range={range} />
        </div>

        {/* Absolutely filled on xl so the queue matches the left column's height and scrolls inside */}
        <div className="relative min-h-[420px]">
          <div className="xl:absolute xl:inset-0"><ActionQueue /></div>
        </div>
      </div>

      {/* Money strip */}
      <MoneyStrip />

      {/* Row 2: weekly rhythm (radar) + revenue trend */}
      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <ChartCard eyebrow="Weekly rhythm" title="Average orders by weekday" to="/reports">
          <WeekdayRadar data={history.data} />
        </ChartCard>
        <ChartCard eyebrow="Over time" title="Revenue trend" to="/reports" actions={<span className="text-xs text-slate-500">Last 60 days</span>}>
          <RevenueTrend data={history.data} />
        </ChartCard>
      </div>

      {/* Row 3: cumulative, by route, hotspots */}
      <div className="mt-5 grid gap-5 lg:grid-cols-2 2xl:grid-cols-3">
        <ChartCard eyebrow="Trajectory" title={`Cumulative revenue · ${range}`} to="/reports">
          <Cumulative data={reports.data?.slice(-days)} />
        </ChartCard>
        <ChartCard eyebrow="By route" title="Route-wise deliveries today" to="/deliveries">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={routes.data?.routes ?? []} barSize={28}>
              <CartesianGrid vertical={false} stroke={CHART.grid} />
              <XAxis dataKey="routeName" tick={CHART.axis} tickLine={false} axisLine={false} interval={0} tickFormatter={(v: string) => (v.length > 14 ? `${v.slice(0, 13)}…` : v)} />
              <YAxis tick={CHART.axis} tickLine={false} axisLine={false} allowDecimals={false} width={28} />
              <Tooltip cursor={{ fill: '#f8fafc' }} />
              <Bar dataKey="delivered" name="Delivered" stackId="a" fill={CHART.green} />
              <Bar dataKey="pending" name="Pending" stackId="a" fill={CHART.amber} />
              <Bar dataKey="notDelivered" name="Not delivered" stackId="a" fill={CHART.red} radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
          <div className="mt-1 flex justify-center gap-4 text-xs text-slate-600">
            <Legend color={CHART.green} label="Delivered" />
            <Legend color={CHART.amber} label="Pending" />
            <Legend color={CHART.red} label="Not delivered" />
          </div>
        </ChartCard>
        <ChartCard eyebrow="Hotspots" title="Top products to pack tomorrow" to="/demand" className="lg:col-span-2 2xl:col-span-1">
          <TopProducts lines={demand.data?.lines} />
        </ChartCard>
      </div>

      {/* Row 4: flow map */}
      <div className="mt-5">
        <OrderFlow />
      </div>

      {/* Row 5: leaderboard */}
      <Card className="mt-5 overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2 font-semibold"><Trophy className="size-4 text-amber-500" /> Leaderboard</div>
          <Link to="/customers" className="text-sm font-medium text-brand-600 hover:underline">All customers</Link>
        </div>
        <div className="grid divide-y divide-slate-100 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
          <div>
            <div className="flex items-center gap-2 px-5 py-3 text-sm font-medium"><span className="grid size-6 place-items-center rounded-md bg-emerald-50 text-emerald-600"><Flame className="size-3.5" /></span> Longest delivery streaks</div>
            <ol>
              {[...(customers.data?.items ?? [])].sort((a, b) => b.streakDays - a.streakDays).slice(0, 5).map((c, i) => (
                <li key={c.id} className="flex items-center gap-3 px-5 py-2.5">
                  <span className={cx('w-5 text-sm font-semibold', i === 0 ? 'text-amber-500' : 'text-slate-400')}>{i + 1}</span>
                  <Avatar name={c.name} size="sm" />
                  <span className="flex-1 truncate text-sm">{c.name}</span>
                  <Badge tone="green"><Flame className="size-3" /> {c.streakDays} days</Badge>
                </li>
              ))}
            </ol>
          </div>
          <div>
            <div className="flex items-center gap-2 px-5 py-3 text-sm font-medium"><span className="grid size-6 place-items-center rounded-md bg-red-50 text-red-600"><AlertTriangle className="size-3.5" /></span> At risk of churning</div>
            <ol>
              {(customers.data?.items ?? [])
                .filter((c) => c.subscriptions.length > 0)
                .map((c) => ({ c, days: c.dailySubscriptionCost ? c.walletBalance / c.dailySubscriptionCost : Infinity }))
                .sort((a, b) => a.days - b.days)
                .slice(0, 5)
                .map(({ c, days: left }) => (
                  <li key={c.id} className="flex items-center gap-3 px-5 py-2.5">
                    <Avatar name={c.name} size="sm" />
                    <span className="flex-1 truncate text-sm">{c.name}</span>
                    <span className="text-xs text-slate-500">{rupees(c.walletBalance)}</span>
                    <Badge tone={left < 2 ? 'red' : 'amber'}>{left < 1 ? 'Under 1 day' : `${Math.floor(left)} day${Math.floor(left) === 1 ? '' : 's'} left`}</Badge>
                  </li>
                ))}
            </ol>
          </div>
        </div>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------- hero

function Hero({ cutoffLabel }: { cutoffLabel: string }) {
  const navigate = useNavigate();
  const me = useQuery({ queryKey: ['me'], queryFn: authApi.me });
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false }).format(new Date()));
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const matches = ALL_PAGES.filter((p) => `${p.label} ${p.group} ${p.keywords ?? ''}`.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 6);
  const date = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long', month: 'long', day: 'numeric' }).format(new Date());

  const chips: { to: string; label: string; icon: Icon }[] = [
    { to: '/demand', label: 'Open demand sheet', icon: ClipboardList },
    { to: '/deliveries', label: "Track today's routes", icon: Truck },
    { to: '/complaints', label: 'Review complaints', icon: MessageSquareWarning },
    { to: '/offers', label: 'Create an offer', icon: Tag },
  ];

  return (
    <Card className="relative bg-gradient-to-br from-white via-white to-brand-50/60 p-6">
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-100 bg-brand-50 px-3 py-1 text-[11px] font-semibold tracking-[0.1em] text-brand-700 uppercase">
          <span className="size-1.5 rounded-full bg-brand-500" /> {greeting}
        </span>
        <span className="text-sm text-slate-500">{date}</span>
        <span className="ml-auto inline-flex items-center gap-1.5 text-xs text-slate-500"><CalendarClock className="size-3.5" /> {cutoffLabel}</span>
      </div>
      <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900">{greeting},</h1>
      <div className="mt-1 font-semibold text-brand-600">{me.data?.name ?? 'Admin'}</div>
      <p className="text-sm text-slate-500">Your dairy cockpit: pack the right amount, deliver before 7, keep customers subscribed.</p>

      <div className="relative mt-5">
        <input
          id="jump-search"
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && matches[0]) navigate(matches[0].to);
            if (e.key === 'Escape') (e.target as HTMLInputElement).blur();
          }}
          placeholder="Type to jump to a page…"
          className="w-full rounded-2xl border border-slate-200 bg-white py-4 pr-24 pl-5 text-sm shadow-xs placeholder:text-slate-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-100 focus:outline-none"
        />
        <kbd className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded-lg bg-brand-700 px-2 py-1 font-mono text-[11px] font-semibold text-white">Ctrl+K</kbd>
        {open && q && (
          <ul className="absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-white py-1 shadow-xl">
            {matches.length === 0 && <li className="px-4 py-3 text-sm text-slate-500">No page matches “{q}”.</li>}
            {matches.map(({ to, label, group, icon: I }, i) => (
              <li key={to}>
                <button onMouseDown={() => navigate(to)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-slate-50">
                  <IconTile icon={I} size="sm" tone={i === 0 ? 'brand' : 'slate'} />
                  <span className="flex-1"><span className="font-medium text-slate-800">{label}</span> <span className="text-xs text-slate-400">· {group}</span></span>
                  {i === 0 && <CornerDownLeft className="size-4 text-slate-400" />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {chips.map(({ to, label, icon: I }) => (
          <Link key={to} to={to} className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-sm text-slate-700 hover:border-brand-500 hover:text-brand-700">
            <I className="size-4 text-brand-600" /> {label}
          </Link>
        ))}
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------- snapshot

function Snapshot({ reports, days, range }: { reports?: DailyReport[]; days: number; range: string }) {
  const tiles = useMemo(() => {
    if (!reports) return null;
    const cur = reports.slice(-days);
    const prev = reports.slice(-2 * days, -days);
    const sum = (rows: DailyReport[], k: keyof DailyReport) => rows.reduce((s, r) => s + (r[k] as number), 0);
    const change = (a: number, b: number) => (b ? (a - b) / b : null);
    const rate = (rows: DailyReport[]) => (sum(rows, 'ordersPlanned') ? sum(rows, 'notDelivered') / sum(rows, 'ordersPlanned') : 0);
    const revenue = sum(cur, 'revenue');
    const delivered = sum(cur, 'delivered');
    const failRate = rate(cur);
    const avgOrders = sum(cur, 'ordersPlanned') / Math.max(1, cur.length);
    return [
      { icon: IndianRupee, tone: 'brand' as const, label: 'Revenue', value: rupees(revenue), change: change(revenue, sum(prev, 'revenue')), spark: cur.map((r) => r.revenue), color: CHART.green, foot: `${rupees(Math.round(revenue / Math.max(1, cur.length) / 100) * 100)} / day` },
      { icon: Truck, tone: 'slate' as const, label: 'Deliveries', value: delivered.toLocaleString('en-IN'), change: change(delivered, sum(prev, 'delivered')), spark: cur.map((r) => r.delivered), color: CHART.blue, foot: `${sum(cur, 'ordersPlanned')} planned` },
      { icon: XCircle, tone: 'red' as const, label: 'Not-delivered rate', value: pct(failRate, 1), change: change(failRate, rate(prev)), spark: cur.map((r) => r.notDeliveredRate), color: CHART.red, foot: `${sum(cur, 'notDelivered')} stops missed`, goodWhenUp: false },
      { icon: ListChecks, tone: 'amber' as const, label: 'Avg orders / day', value: avgOrders.toFixed(1), change: change(avgOrders, sum(prev, 'ordersPlanned') / Math.max(1, prev.length)), spark: cur.map((r) => r.ordersPlanned), color: CHART.amber, foot: 'Growth signal' },
    ];
  }, [reports, days]);

  if (!tiles) return <Spinner />;
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-4">
      {tiles.map((t, i) => (
        <Card key={t.label} className={cx('p-4', i === 0 && 'border-brand-100 bg-gradient-to-br from-brand-50/80 to-white')}>
          <div className="flex items-start justify-between">
            <IconTile icon={t.icon} tone={t.tone} />
            <TrendPill change={t.change} goodWhenUp={t.goodWhenUp ?? true} />
          </div>
          <div className="mt-3 text-[11px] font-semibold tracking-[0.1em] text-slate-500 uppercase">{t.label}</div>
          <div className="text-xl font-bold text-slate-900">{t.value}</div>
          <div className="mt-1 flex items-end justify-between">
            <Sparkline data={t.spark} color={t.color} />
            <span className="text-[11px] text-slate-400">{t.foot} · vs prev {range}</span>
          </div>
        </Card>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- money

function MoneyStrip() {
  const today = istDate();
  const monthStart = `${today.slice(0, 8)}01`;
  const q = useQuery({ queryKey: ['finance', monthStart, today], queryFn: () => financeApi.summary(monthStart, today), refetchInterval: 60_000 });
  if (!q.data) return <Card className="mt-5 h-36"><Spinner /></Card>;
  const s = q.data;
  const ch = (a: number, b: number) => (b ? (a - b) / b : null);
  const turnoverCh = ch(s.current.turnover, s.previous.turnover);
  const month = new Intl.DateTimeFormat('en-IN', { month: 'long', timeZone: 'UTC' }).format(new Date(`${monthStart}T00:00:00Z`));

  return (
    <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,2fr)]">
      {/* Hot card */}
      <Link to="/finance" className="group relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-600 via-brand-600 to-brand-700 p-6 text-white shadow-lg shadow-brand-600/20">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.12em] text-white/80 uppercase">
            <span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-white/70" /><span className="relative inline-flex size-2 rounded-full bg-white" /></span>
            Turnover · {month} to date
          </span>
          {turnoverCh !== null && <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold">{turnoverCh >= 0 ? '▲' : '▼'} {(Math.abs(turnoverCh) * 100).toFixed(1)}% vs last {s.daily.length}d</span>}
        </div>
        <div className="mt-3 text-4xl font-bold tracking-tight">{rupees(s.current.turnover)}</div>
        <div className="mt-1 text-sm text-white/75">
          {s.current.deliveredOrders} delivered orders · avg {rupees(s.avgOrderValue)} · net {rupees(s.current.netRevenue)}
        </div>
        <div className="mt-4 h-14 opacity-90">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={s.daily.map((d) => ({ v: d.turnover }))} margin={{ top: 0, left: 0, right: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="hot" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#fff" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="#fff" stopOpacity={0} />
                </linearGradient>
              </defs>
              <Area type="monotone" dataKey="v" stroke="#fff" strokeWidth={2} fill="url(#hot)" isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <span className="absolute right-5 bottom-4 text-xs font-medium text-white/80 group-hover:text-white">Open finance →</span>
        <BadgeIndianRupee className="pointer-events-none absolute -top-6 -right-6 size-36 text-white/5" />
      </Link>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <MoneyTile icon={Banknote} label="Collections" value={rupees(s.current.collections)} sub={`Razorpay recharges${s.failedPayments ? ` · ${s.failedPayments} failed` : ''}`} change={ch(s.current.collections, s.previous.collections)} />
        <MoneyTile icon={PiggyBank} label="Wallet float" value={rupees(s.walletFloat)} sub="Prepaid by customers, owed in milk" tone="amber" />
        <MoneyTile icon={ReceiptIndianRupee} label="Offers & refunds" value={rupees(s.current.discounts + s.current.refunds)} sub={`${((s.current.discounts + s.current.refunds) / Math.max(1, s.current.turnover) * 100).toFixed(1)}% of turnover`} change={ch(s.current.discounts + s.current.refunds, s.previous.discounts + s.previous.refunds)} goodWhenUp={false} />
        <MoneyTile icon={AlertTriangle} label="Revenue at risk" value={rupees(s.lowBalanceExposure)} sub="Next 30 days of low-balance plans" tone={s.lowBalanceExposure ? 'red' : undefined} to="/customers?lowBalance=1" />
      </div>
    </div>
  );
}

function MoneyTile({ icon, label, value, sub, change, goodWhenUp, tone, to = '/finance' }: { icon: Icon; label: string; value: string; sub: string; change?: number | null; goodWhenUp?: boolean; tone?: 'amber' | 'red'; to?: string }) {
  return (
    <Link to={to} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors hover:border-brand-500">
      <div className="flex items-start justify-between">
        <IconTile icon={icon} tone={tone ?? 'brand'} />
        {change !== undefined && <TrendPill change={change} goodWhenUp={goodWhenUp} />}
      </div>
      <div className="mt-2.5 text-[11px] font-semibold tracking-[0.1em] text-slate-500 uppercase">{label}</div>
      <div className={cx('text-xl font-bold', tone === 'red' ? 'text-red-600' : 'text-slate-900')}>{value}</div>
      <div className="text-[11px] text-slate-400">{sub}</div>
    </Link>
  );
}

// ---------------------------------------------------------------- action queue

type QueueKind = 'complaint' | 'balance' | 'unassigned';
function ActionQueue() {
  const [filter, setFilter] = useState<QueueKind | 'all'>('all');
  const complaints = useQuery({ queryKey: ['complaints', 'open'], queryFn: () => complaintsApi.list('open') });
  const customers = useQuery({ queryKey: ['customers', 'all'], queryFn: () => customersApi.list({ pageSize: 500 }) });

  const items = useMemo(() => {
    const out: { id: string; kind: QueueKind; title: string; meta: string; sub: string; action: string; to: string; progress: number }[] = [];
    for (const c of complaints.data ?? [])
      out.push({ id: c.id, kind: 'complaint', title: c.customerName, meta: ago(c.createdAt), sub: `${cap(c.type)} complaint · ${fmtDate(c.deliveryDate)}`, action: 'Resolve', to: '/complaints', progress: 0.25 });
    for (const c of customers.data?.items ?? []) {
      if (c.dailySubscriptionCost > 0 && c.walletBalance < c.dailySubscriptionCost * 2)
        out.push({ id: `b-${c.id}`, kind: 'balance', title: c.name, meta: `${rupees(c.walletBalance)} left`, sub: `Wallet covers under 2 days · ${c.phone}`, action: 'Top-up', to: `/customers?q=${c.phone}`, progress: c.walletBalance / (c.dailySubscriptionCost * 2) });
      if (!c.riderId)
        out.push({ id: `u-${c.id}`, kind: 'unassigned', title: c.name, meta: c.area, sub: c.subscriptions.length ? 'Has a plan but no route' : 'New sign-up, no route yet', action: 'Assign', to: '/riders', progress: 0 });
    }
    return out;
  }, [complaints.data, customers.data]);

  const shown = filter === 'all' ? items : items.filter((i) => i.kind === filter);
  const count = (k: QueueKind) => items.filter((i) => i.kind === k).length;
  const chips: { key: QueueKind | 'all'; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'complaint', label: `Complaints ${count('complaint')}` },
    { key: 'balance', label: `Low balance ${count('balance')}` },
    { key: 'unassigned', label: `Unassigned ${count('unassigned')}` },
  ];
  const tone = { complaint: 'red', balance: 'amber', unassigned: 'blue' } as const;

  return (
    <Card className="flex h-full max-h-[640px] flex-col overflow-hidden xl:max-h-none">
      <div className="border-b border-slate-100 p-5">
        <div className="flex items-center gap-3">
          <IconTile icon={Inbox} tone="brand" />
          <div>
            <div className="font-semibold text-slate-900">Action queue</div>
            <div className="text-xs text-slate-500">Things waiting on you today</div>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {chips.map((c) => (
            <button key={c.key} onClick={() => setFilter(c.key)} className={cx('rounded-full border px-3 py-1 text-xs font-medium', filter === c.key ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-slate-200 text-slate-600 hover:bg-slate-50')}>
              {c.label}
            </button>
          ))}
        </div>
      </div>
      <ul className="flex-1 divide-y divide-slate-100 overflow-y-auto">
        {shown.length === 0 && <li className="px-5 py-10 text-center text-sm text-slate-500">Nothing waiting. Nice.</li>}
        {shown.slice(0, 8).map((i) => (
          <li key={i.id}>
            <Link to={i.to} className="flex items-center gap-3 px-5 py-3.5 hover:bg-slate-50">
              <Ring value={i.progress} tone={tone[i.kind]} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate font-medium text-slate-900">{i.title}</span>
                  <span className="shrink-0 text-xs text-slate-400">{i.meta}</span>
                </div>
                <div className="truncate text-xs text-slate-500">{i.sub}</div>
              </div>
              <Badge tone={tone[i.kind]} dot>{i.action}</Badge>
              <ChevronRight className="size-4 text-slate-300" />
            </Link>
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
        <span>Showing {Math.min(8, shown.length)} of {shown.length}</span>
        <Link to={filter === 'balance' ? '/customers?lowBalance=1' : filter === 'unassigned' ? '/riders' : '/complaints'} className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline">
          View all <ChevronRight className="size-3.5" />
        </Link>
      </div>
    </Card>
  );
}

function Ring({ value, tone }: { value: number; tone: 'red' | 'amber' | 'blue' }) {
  const c = { red: CHART.red, amber: CHART.amber, blue: CHART.blue }[tone];
  const r = 9;
  const len = 2 * Math.PI * r;
  const v = Math.max(0.08, Math.min(1, value));
  return (
    <svg viewBox="0 0 24 24" className="size-6 shrink-0 -rotate-90">
      <circle cx="12" cy="12" r={r} fill="none" stroke="#e2e8f0" strokeWidth="2.5" />
      <circle cx="12" cy="12" r={r} fill="none" stroke={c} strokeWidth="2.5" strokeLinecap="round" strokeDasharray={`${v * len} ${len}`} />
    </svg>
  );
}

// ---------------------------------------------------------------- charts

function WeekdayRadar({ data }: { data?: DailyReport[] }) {
  const rows = useMemo(() => {
    const acc = WEEKDAYS.map((day) => ({ day, total: 0, n: 0 }));
    for (const r of data ?? []) {
      const w = new Date(`${r.date}T00:00:00Z`).getUTCDay();
      acc[w].total += r.ordersPlanned;
      acc[w].n++;
    }
    return acc.map((a) => ({ day: a.day, avg: a.n ? +(a.total / a.n).toFixed(1) : 0 }));
  }, [data]);
  const best = rows.reduce((a, b) => (b.avg > a.avg ? b : a), rows[0]);
  if (!data) return <Spinner />;
  return (
    <div className="relative">
      <ResponsiveContainer width="100%" height={280}>
        <RadarChart data={rows} outerRadius="72%">
          <PolarGrid stroke={CHART.grid} />
          <PolarAngleAxis dataKey="day" tick={CHART.axis} />
          <PolarRadiusAxis tick={false} axisLine={false} />
          <Tooltip formatter={(v) => [`${v} orders`, 'Average']} />
          <Radar dataKey="avg" stroke={CHART.green} fill={CHART.green} fillOpacity={0.25} strokeWidth={2} />
        </RadarChart>
      </ResponsiveContainer>
      <p className="text-center text-xs text-slate-500">Busiest day: <b className="text-slate-700">{best.day}</b> ({best.avg} orders). Use it to plan procurement.</p>
    </div>
  );
}

function RevenueTrend({ data }: { data?: DailyReport[] }) {
  if (!data) return <Spinner />;
  const rows = data.map((r) => ({ label: fmtDate(r.date).replace(/^\w+, /, ''), revenue: r.revenue / 100, orders: r.ordersPlanned }));
  return (
    <ResponsiveContainer width="100%" height={300}>
      <AreaChart data={rows} margin={{ left: 0, right: 8, top: 10 }}>
        <defs>
          <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={CHART.green} stopOpacity={0.3} />
            <stop offset="100%" stopColor={CHART.green} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke={CHART.grid} />
        <XAxis dataKey="label" tick={CHART.axis} tickLine={false} axisLine={false} minTickGap={30} />
        <YAxis tick={CHART.axis} tickLine={false} axisLine={false} tickFormatter={(v) => `₹${kfmt(v)}`} width={48} />
        <Tooltip formatter={(v, n) => (n === 'Revenue' ? `₹${Number(v).toLocaleString('en-IN')}` : v)} />
        <Area type="monotone" dataKey="revenue" name="Revenue" stroke={CHART.green} strokeWidth={2} fill="url(#rev)" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

function Cumulative({ data }: { data?: DailyReport[] }) {
  if (!data) return <Spinner />;
  let run = 0;
  const rows = data.map((r) => ({ label: fmtDate(r.date).replace(/^\w+, /, ''), total: (run += r.revenue) / 100 }));
  return (
    <ResponsiveContainer width="100%" height={240}>
      <AreaChart data={rows} margin={{ left: 0, right: 8, top: 10 }}>
        <defs>
          <linearGradient id="cum" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={CHART.green} stopOpacity={0.25} />
            <stop offset="100%" stopColor={CHART.green} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke={CHART.grid} />
        <XAxis dataKey="label" tick={CHART.axis} tickLine={false} axisLine={false} minTickGap={24} />
        <YAxis tick={CHART.axis} tickLine={false} axisLine={false} tickFormatter={(v) => `₹${kfmt(v)}`} width={48} />
        <Tooltip formatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`} />
        <Area type="monotone" dataKey="total" name="Cumulative" stroke={CHART.green} strokeWidth={2} fill="url(#cum)" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

const BAR_COLORS = [CHART.blue, CHART.amber, CHART.teal, '#a855f7', CHART.green, CHART.red, CHART.slate];
function TopProducts({ lines }: { lines?: { productId: string; productName: string; unit: string; totalQty: number }[] }) {
  if (!lines) return <Spinner />;
  const rows = [...lines].sort((a, b) => b.totalQty - a.totalQty).map((l) => ({ name: `${l.productName} ${l.unit}`, qty: l.totalQty }));
  return (
    <ResponsiveContainer width="100%" height={Math.max(220, rows.length * 36)}>
      <BarChart data={rows} layout="vertical" margin={{ left: 8, right: 36 }} barSize={14}>
        <CartesianGrid horizontal={false} stroke={CHART.grid} />
        <XAxis type="number" tick={CHART.axis} tickLine={false} axisLine={false} allowDecimals={false} />
        <YAxis type="category" dataKey="name" tick={{ ...CHART.axis, fill: '#475569' }} tickLine={false} axisLine={false} width={150} tickFormatter={(v: string) => (v.length > 22 ? `${v.slice(0, 21)}…` : v)} />
        <Tooltip formatter={(v) => [`${v} units`, 'To pack']} cursor={{ fill: '#f8fafc' }} />
        <Bar dataKey="qty" radius={[0, 6, 6, 0]} label={{ position: 'right', fontSize: 11, fontWeight: 600, fill: '#334155' }}>
          {rows.map((_, i) => <Cell key={i} fill={BAR_COLORS[i % BAR_COLORS.length]} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

function OrderFlow() {
  const [view, setView] = useState<'graph' | 'table'>('graph');
  const demand = useQuery({ queryKey: ['demand', 'tomorrow'], queryFn: demandApi.tomorrow });
  if (!demand.data) return <ChartCard eyebrow="Breakdown map" title="Tomorrow's order flow"><Spinner /></ChartCard>;
  const d = demand.data;
  const name = (id: string) => d.lines.find((l) => l.productId === id);
  const groups = d.byRider.map((r) => ({
    id: r.riderId,
    label: r.riderName,
    value: r.lines.reduce((s, l) => s + l.qty, 0),
    children: r.lines.map((l) => ({ id: `${r.riderId}-${l.productId}`, label: name(l.productId) ? `${name(l.productId)!.productName} ${name(l.productId)!.unit}` : l.productId, value: l.qty })),
  }));
  return (
    <ChartCard
      eyebrow="Breakdown map"
      title={`Tomorrow's order flow · ${fmtDate(d.deliveryDate)}`}
      to="/demand"
      actions={
        <div className="inline-flex rounded-full border border-slate-200 p-0.5 text-xs font-semibold">
          {(['graph', 'table'] as const).map((v) => (
            <button key={v} onClick={() => setView(v)} className={cx('rounded-full px-3 py-1 capitalize', view === v ? 'bg-brand-600 text-white' : 'text-slate-600')}>{v}</button>
          ))}
        </div>
      }
    >
      {view === 'graph' ? (
        <FlowMap hubLabel={d.locked ? 'locked' : 'orders'} hubValue={String(d.totalOrders)} groups={groups} />
      ) : (
        <Table head={['Route', 'Product', 'Units']}>
          {groups.flatMap((g) => g.children.map((c, i) => (
            <tr key={c.id}>
              <Td className="font-medium">{i === 0 ? g.label : ''}</Td>
              <Td>{c.label}</Td>
              <Td className="font-semibold">{c.value}</Td>
            </tr>
          )))}
        </Table>
      )}
    </ChartCard>
  );
}

// ---------------------------------------------------------------- helpers

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
function ago(iso: string) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (m < 60) return `${Math.max(1, m)}m ago`;
  if (m < 60 * 24) return `${Math.round(m / 60)}h ago`;
  return `${Math.round(m / 1440)}d ago`;
}

export function ProgressBar({ total, delivered, failed }: { total: number; delivered: number; failed: number }) {
  const w = (n: number) => `${total ? (n / total) * 100 : 0}%`;
  return (
    <div className="flex h-2 min-w-32 flex-1 overflow-hidden rounded-full bg-slate-100">
      <div className="bg-emerald-500" style={{ width: w(delivered) }} />
      <div className="bg-red-400" style={{ width: w(failed) }} />
    </div>
  );
}
