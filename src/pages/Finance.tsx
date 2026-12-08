import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle, BadgeIndianRupee, Banknote, CreditCard, Download, Gift, Landmark, PiggyBank, ReceiptIndianRupee, RotateCcw, ShieldCheck, Smartphone, TrendingUp, Wallet, XCircle,
} from 'lucide-react';
import { Bar, CartesianGrid, Cell, ComposedChart, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { financeApi } from '../api';
import type { FinanceSummary, Payment, PaymentMethod, PaymentStatus } from '../api/types';
import { CHART, ChartCard, Legend, RangeToggle, Sparkline, TrendPill } from '../components/charts';
import { Badge, Button, Card, ErrorBox, IconTile, PageHeader, Panel, Spinner, Table, Tabs, Td, cx, type Icon } from '../components/ui';
import { downloadCsv, rupees } from '../lib/format';
import { addDays, fmtDate, fmtDateTime, istDate } from '../lib/time';

const RANGES = { '7D': 7, '14D': 14, '30D': 30 } as const;
type Range = keyof typeof RANGES;
const METHOD: Record<PaymentMethod, { label: string; icon: Icon; color: string }> = {
  upi: { label: 'UPI', icon: Smartphone, color: CHART.green },
  card: { label: 'Card', icon: CreditCard, color: CHART.blue },
  netbanking: { label: 'Netbanking', icon: Landmark, color: CHART.amber },
};
const change = (a: number, b: number) => (b ? (a - b) / b : null);
const krs = (p: number) => {
  const r = p / 100;
  return r >= 100000 ? `₹${(r / 100000).toFixed(2)}L` : r >= 1000 ? `₹${(r / 1000).toFixed(1)}K` : `₹${Math.round(r)}`;
};

export function FinancePage() {
  const [range, setRange] = useState<Range>('30D');
  const to = istDate();
  const from = addDays(to, -(RANGES[range] - 1));
  const q = useQuery({ queryKey: ['finance', from, to], queryFn: () => financeApi.summary(from, to), refetchInterval: 60_000 });

  return (
    <>
      <PageHeader
        title="Finance"
        badge={<Badge tone="amber" dot>Razorpay test mode</Badge>}
        subtitle={`Money in, money out and what customers have prepaid · ${fmtDate(from)} to ${fmtDate(to)}`}
        actions={<RangeToggle options={Object.keys(RANGES) as Range[]} value={range} onChange={setRange} />}
      />
      {q.isPending ? <Spinner /> : q.isError ? <ErrorBox error={q.error} /> : (
        <FinanceBody s={q.data} range={range} />
      )}
      <PaymentsTable from={from} to={to} />
    </>
  );
}

function FinanceBody({ s, range }: { s: FinanceSummary; range: string }) {
  const c = s.current;
  const p = s.previous;
  const dailyTurnover = c.turnover / Math.max(1, s.daily.length);
  const floatDays = dailyTurnover ? s.walletFloat / dailyTurnover : 0;
  const rows = s.daily.map((d) => ({ label: fmtDate(d.date).replace(/^\w+, /, ''), turnover: d.turnover / 100, collections: d.collections / 100 }));
  const methodTotal = s.byMethod.reduce((a, m) => a + m.amount, 0) || 1;

  return (
    <>
      {/* Headline money cards */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-4">
        <HotCard label="Turnover" sub="Value of delivered orders" value={rupees(c.turnover)} change={change(c.turnover, p.turnover)} spark={s.daily.map((d) => d.turnover)} range={range} />
        <MoneyCard icon={Banknote} label="Collections" sub="Recharges through Razorpay" value={rupees(c.collections)} change={change(c.collections, p.collections)} spark={s.daily.map((d) => d.collections)} color={CHART.blue} range={range} />
        <MoneyCard icon={ReceiptIndianRupee} label="Net revenue" sub="Turnover − discounts − refunds" value={rupees(c.netRevenue)} change={change(c.netRevenue, p.netRevenue)} spark={s.daily.map((d) => d.turnover - d.discounts - d.refunds)} color={CHART.teal} range={range} />
        <MoneyCard icon={PiggyBank} label="Wallet float" sub={`Prepaid, owed in milk · ~${floatDays.toFixed(1)} days of sales`} value={rupees(s.walletFloat)} tone="amber" />
      </div>

      <div className="mb-6 grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <ChartCard eyebrow="Cash flow" title="Turnover vs collections">
          <ResponsiveContainer width="100%" height={300}>
            <ComposedChart data={rows} margin={{ left: 0, right: 8, top: 10 }}>
              <CartesianGrid vertical={false} stroke={CHART.grid} />
              <XAxis dataKey="label" tick={CHART.axis} tickLine={false} axisLine={false} minTickGap={20} />
              <YAxis tick={CHART.axis} tickLine={false} axisLine={false} width={52} tickFormatter={(v) => krs(v * 100)} />
              <Tooltip formatter={(v, n) => [`₹${Number(v).toLocaleString('en-IN')}`, n]} cursor={{ fill: '#f8fafc' }} />
              <Bar dataKey="collections" name="Collections" fill={CHART.blue} fillOpacity={0.25} radius={[4, 4, 0, 0]} maxBarSize={22} />
              <Line type="monotone" dataKey="turnover" name="Turnover" stroke={CHART.green} strokeWidth={2.5} dot={false} />
            </ComposedChart>
          </ResponsiveContainer>
          <div className="mt-1 flex justify-center gap-4 text-xs text-slate-600">
            <Legend color={CHART.green} label="Turnover (earned)" />
            <Legend color="#93b4f5" label="Collections (cash in)" />
          </div>
          <p className="mt-2 text-center text-xs text-slate-500">
            Collections above turnover grow the wallet float; below it, customers are spending down prepaid money.
          </p>
        </ChartCard>

        <ChartCard eyebrow="Payments" title="Collections by method">
          <div className="relative">
            <ResponsiveContainer width="100%" height={190}>
              <PieChart>
                <Pie data={s.byMethod} dataKey="amount" nameKey="method" innerRadius={58} outerRadius={82} paddingAngle={2} stroke="none">
                  {s.byMethod.map((m) => <Cell key={m.method} fill={METHOD[m.method].color} />)}
                </Pie>
                <Tooltip formatter={(v, n) => [rupees(Number(v)), METHOD[n as PaymentMethod]?.label ?? n]} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
              <div>
                <div className="text-lg font-bold text-slate-900">{krs(c.collections)}</div>
                <div className="text-[11px] text-slate-500">collected</div>
              </div>
            </div>
          </div>
          <ul className="mt-2 space-y-2">
            {s.byMethod.map((m) => {
              const M = METHOD[m.method];
              return (
                <li key={m.method} className="flex items-center gap-3 text-sm">
                  <IconTile icon={M.icon} size="sm" />
                  <span className="flex-1">{M.label} <span className="text-xs text-slate-400">· {m.count} payments</span></span>
                  <span className="font-semibold">{rupees(m.amount)}</span>
                  <span className="w-10 text-right text-xs text-slate-500">{Math.round((m.amount / methodTotal) * 100)}%</span>
                </li>
              );
            })}
          </ul>
        </ChartCard>
      </div>

      <div className="mb-6 grid gap-5 lg:grid-cols-2 2xl:grid-cols-3">
        <ChartCard eyebrow="By product" title="Turnover by product">
          <ul className="space-y-3">
            {s.byProduct.map((b, i) => {
              const max = s.byProduct[0]?.turnover || 1;
              return (
                <li key={b.productId}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="truncate">{b.productName} <span className="text-slate-400">{b.unit}</span></span>
                    <span className="font-semibold">{rupees(b.turnover)} <span className="text-xs font-normal text-slate-400">· {b.units} units</span></span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full" style={{ width: `${(b.turnover / max) * 100}%`, background: [CHART.green, CHART.blue, CHART.teal, CHART.amber, '#a855f7'][i % 5] }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </ChartCard>

        <ChartCard eyebrow="Money out" title="Discounts, refunds and adjustments">
          <ul className="divide-y divide-slate-100">
            <OutRow icon={Gift} label="Offer bonuses & rewards" value={c.discounts} prev={p.discounts} share={c.discounts / Math.max(1, c.turnover)} />
            <OutRow icon={RotateCcw} label="Complaint refunds" value={c.refunds} prev={p.refunds} share={c.refunds / Math.max(1, c.turnover)} />
            <OutRow icon={Wallet} label="Manual credits (admin)" value={s.manualCredits} />
            <OutRow icon={Wallet} label="Manual debits (admin)" value={-s.manualDebits} />
          </ul>
          <p className="mt-3 text-xs text-slate-500">Shares are a percentage of turnover. Keep offers + refunds under ~5% of turnover.</p>
        </ChartCard>

        <ChartCard eyebrow="Health" title="Money signals" className="lg:col-span-2 2xl:col-span-1">
          <div className="grid grid-cols-2 gap-3">
            <Signal icon={BadgeIndianRupee} label="Avg order value" value={rupees(s.avgOrderValue)} sub={`${c.deliveredOrders} delivered orders`} />
            <Signal icon={TrendingUp} label="Daily turnover" value={rupees(Math.round(dailyTurnover / 100) * 100)} sub="Average this period" />
            <Signal icon={XCircle} label="Failed payments" value={String(s.failedPayments)} sub="Customer may retry" warn={s.failedPayments > 0} />
            <Signal icon={AlertTriangle} label="Revenue at risk" value={rupees(s.lowBalanceExposure)} sub="30 days of low-balance plans" warn={s.lowBalanceExposure > 0} />
          </div>
          <Link to="/customers?lowBalance=1" className="mt-4 inline-flex text-sm font-medium text-brand-600 hover:underline">See low-balance customers</Link>
        </ChartCard>
      </div>
    </>
  );
}

function HotCard({ label, sub, value, change: ch, spark, range }: { label: string; sub: string; value: string; change: number | null; spark: number[]; range: string }) {
  return (
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-600 to-brand-700 p-5 text-white shadow-lg shadow-brand-600/20">
      <div className="flex items-start justify-between">
        <div className="grid size-10 place-items-center rounded-xl bg-white/15"><BadgeIndianRupee className="size-5" /></div>
        {ch !== null && <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-semibold">{ch >= 0 ? '▲' : '▼'} {(Math.abs(ch) * 100).toFixed(1)}%</span>}
      </div>
      <div className="mt-3 text-[11px] font-semibold tracking-[0.1em] text-white/70 uppercase">{label}</div>
      <div className="text-2xl font-bold">{value}</div>
      <div className="mt-1 flex items-end justify-between">
        <Sparkline data={spark} color="#ffffff" />
        <span className="text-[11px] text-white/70">{sub} · vs prev {range}</span>
      </div>
      <BadgeIndianRupee className="pointer-events-none absolute -right-4 -bottom-6 size-28 text-white/5" />
    </div>
  );
}

function MoneyCard({ icon, label, sub, value, change: ch, spark, color, tone, range }: { icon: Icon; label: string; sub: string; value: string; change?: number | null; spark?: number[]; color?: string; tone?: 'amber'; range?: string }) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between">
        <IconTile icon={icon} tone={tone ?? 'slate'} />
        {ch !== undefined && <TrendPill change={ch} />}
      </div>
      <div className="mt-3 text-[11px] font-semibold tracking-[0.1em] text-slate-500 uppercase">{label}</div>
      <div className="text-2xl font-bold text-slate-900">{value}</div>
      <div className="mt-1 flex items-end justify-between gap-2">
        {spark ? <Sparkline data={spark} color={color} /> : <span />}
        <span className="text-right text-[11px] text-slate-400">{sub}{range ? ` · vs prev ${range}` : ''}</span>
      </div>
    </Card>
  );
}

function OutRow({ icon, label, value, prev, share }: { icon: Icon; label: string; value: number; prev?: number; share?: number }) {
  return (
    <li className="flex items-center gap-3 py-3">
      <IconTile icon={icon} size="sm" />
      <div className="flex-1">
        <div className="text-sm">{label}</div>
        {share !== undefined && <div className="text-[11px] text-slate-400">{(share * 100).toFixed(1)}% of turnover</div>}
      </div>
      <span className={cx('font-semibold', value < 0 ? 'text-red-600' : 'text-slate-900')}>{rupees(value)}</span>
      {prev !== undefined && <TrendPill change={change(value, prev)} goodWhenUp={false} />}
    </li>
  );
}

function Signal({ icon, label, value, sub, warn }: { icon: Icon; label: string; value: string; sub: string; warn?: boolean }) {
  return (
    <div className={cx('rounded-xl border p-3', warn ? 'border-amber-200 bg-amber-50/50' : 'border-slate-200')}>
      <IconTile icon={icon} size="sm" tone={warn ? 'amber' : 'slate'} />
      <div className="mt-2 text-xs text-slate-500">{label}</div>
      <div className={cx('font-semibold', warn ? 'text-amber-700' : 'text-slate-900')}>{value}</div>
      <div className="text-[11px] text-slate-400">{sub}</div>
    </div>
  );
}

// ---------------------------------------------------------------- payments

type PayTab = PaymentStatus | 'all';
function PaymentsTable({ from, to }: { from: string; to: string }) {
  const [tab, setTab] = useState<PayTab>('all');
  const q = useQuery({ queryKey: ['payments', from, to], queryFn: () => financeApi.payments({ from, to }) });
  const all = q.data ?? [];
  const shown = useMemo(() => (tab === 'all' ? all : all.filter((p) => p.status === tab)), [all, tab]);
  const count = (s: PayTab) => (s === 'all' ? all.length : all.filter((p) => p.status === s).length);

  function exportCsv() {
    downloadCsv(`recharges-${from}-to-${to}.csv`, [
      ['Date', 'Customer', 'Amount (Rs)', 'Bonus (Rs)', 'Offer', 'Method', 'Status', 'Verified by', 'Razorpay order', 'Razorpay payment'],
      ...shown.map((p: Payment) => [p.createdAt, p.customerName, p.amount / 100, p.bonus / 100, p.offerCode ?? '', p.method, p.status, p.verifiedBy ?? '', p.razorpayOrderId, p.razorpayPaymentId ?? '']),
    ]);
  }

  return (
    <Panel
      title="Wallet recharges · Razorpay"
      action={<Button variant="secondary" size="sm" onClick={exportCsv} disabled={!shown.length}><Download className="size-3.5" /> CSV</Button>}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
        <Tabs<PayTab>
          value={tab}
          onChange={setTab}
          tabs={[
            { key: 'all', label: 'All', count: count('all') },
            { key: 'captured', label: 'Captured', count: count('captured') },
            { key: 'failed', label: 'Failed', count: count('failed') },
          ]}
        />
        <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
          <ShieldCheck className="size-4 text-emerald-600" /> Wallet is credited only after the server verifies the signature or webhook, once per payment id.
        </span>
      </div>
      {q.isPending ? <Spinner /> : q.isError ? <ErrorBox error={q.error} /> : (
        <Table head={['When', 'Customer', 'Amount', 'Offer bonus', 'Method', 'Status', 'Verified by', 'Razorpay IDs']}>
          {shown.slice(0, 50).map((p) => {
            const M = METHOD[p.method];
            return (
              <tr key={p.id}>
                <Td className="whitespace-nowrap text-slate-500">{fmtDateTime(p.createdAt)}</Td>
                <Td><Link to={`/customers/${p.customerId}`} className="font-medium text-slate-900 hover:text-brand-700 hover:underline">{p.customerName}</Link></Td>
                <Td className="font-semibold">{rupees(p.amount)}</Td>
                <Td>{p.bonus ? <Badge tone="green">+{rupees(p.bonus)} · {p.offerCode}</Badge> : <span className="text-slate-400">—</span>}</Td>
                <Td><span className="inline-flex items-center gap-1.5"><M.icon className="size-4 text-slate-400" />{M.label}</span></Td>
                <Td><Badge tone={p.status === 'captured' ? 'green' : p.status === 'failed' ? 'red' : 'amber'} dot>{p.status}</Badge></Td>
                <Td className="text-slate-600 capitalize">{p.verifiedBy ?? '—'}</Td>
                <Td className="font-mono text-[11px] text-slate-500">
                  <div>{p.razorpayOrderId}</div>
                  <div>{p.razorpayPaymentId ?? '—'}</div>
                </Td>
              </tr>
            );
          })}
        </Table>
      )}
      {shown.length > 50 && <div className="px-5 py-3 text-xs text-slate-500">Showing latest 50 of {shown.length}. Export CSV for all.</div>}
    </Panel>
  );
}
