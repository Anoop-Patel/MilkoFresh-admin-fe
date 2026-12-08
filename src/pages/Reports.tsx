import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { reportsApi, wastageApi } from '../api';
import { REASON_LABEL } from './Deliveries';
import { Badge, ErrorBox, PageHeader, Panel, Spinner, StatCard, Table, Tabs, Td } from '../components/ui';
import { BarChart3, IndianRupee, ListChecks, PackageX, Recycle, Tag, Trash2, Undo2, XCircle } from 'lucide-react';
import { pct, rupees } from '../lib/format';
import { addDays, fmtDate, istDate } from '../lib/time';

type Tab = 'daily' | 'wastage';
export function ReportsPage() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'daily';
  const tabs = (
    <div className="mb-6">
      <Tabs<Tab> value={tab} onChange={(t) => setParams(t === 'daily' ? {} : { tab: t }, { replace: true })} tabs={[{ key: 'daily', label: 'Daily', icon: BarChart3 }, { key: 'wastage', label: 'Wastage', icon: PackageX }]} />
    </div>
  );
  return tab === 'daily' ? <Daily tabs={tabs} /> : <Wastage tabs={tabs} />;
}

function Daily({ tabs }: { tabs: React.ReactNode }) {
  const to = istDate();
  const from = addDays(to, -7);
  const q = useQuery({ queryKey: ['reports', from, to], queryFn: () => reportsApi.daily(from, to) });
  if (q.isPending) return <Spinner />;
  if (q.isError) return <ErrorBox error={q.error} />;

  const rows = q.data.map((r) => ({ ...r, label: fmtDate(r.date), revenueRs: r.revenue / 100, ndPct: +(r.notDeliveredRate * 100).toFixed(1) }));
  const revenue = q.data.reduce((s, r) => s + r.revenue, 0);
  const planned = q.data.reduce((s, r) => s + r.ordersPlanned, 0);
  const failed = q.data.reduce((s, r) => s + r.notDelivered, 0);
  const discounts = q.data.reduce((s, r) => s + r.discountsGiven, 0);

  return (
    <>
      <PageHeader title="Reports" badge={<Badge tone="blue">Last 8 days</Badge>} subtitle={`${fmtDate(from)} to ${fmtDate(to)}`} />
      {tabs}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={IndianRupee} label="Revenue" value={rupees(revenue)} hint="Delivered orders only" />
        <StatCard icon={ListChecks} label="Orders planned" value={planned} />
        <StatCard icon={XCircle} label="Not-delivered rate" value={pct(planned ? failed / planned : 0, 1)} tone={failed / planned > 0.05 ? 'red' : 'green'} hint={`${failed} stops`} />
        <StatCard icon={Tag} label="Discounts given" value={rupees(discounts)} />
      </div>
      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Panel title="Daily revenue (₹)" bodyClassName="p-5">
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={rows}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`} />
              <Bar dataKey="revenueRs" name="Revenue" fill="#2e8b3e" radius={[6, 6, 0, 0]} maxBarSize={44} />
            </BarChart>
          </ResponsiveContainer>
        </Panel>
        <Panel title="Not-delivered rate (%)" bodyClassName="p-5">
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={rows}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} unit="%" />
              <Tooltip formatter={(v) => `${v}%`} />
              <Line dataKey="ndPct" name="Not delivered" stroke="#dc2626" strokeWidth={2} dot />
            </LineChart>
          </ResponsiveContainer>
        </Panel>
      </div>
      <Panel title="Day by day">
        <Table head={['Date', 'Planned', 'Delivered', 'Not delivered', 'Skipped', 'Revenue', 'Discounts']}>
          {[...q.data].reverse().map((r) => (
            <tr key={r.date}>
              <Td className="font-medium">{fmtDate(r.date)} {r.date === to && <Badge tone="green" dot>Live</Badge>}</Td>
              <Td>{r.ordersPlanned}</Td>
              <Td>{r.delivered}</Td>
              <Td>{r.notDelivered} <span className="text-xs text-slate-500">({pct(r.notDeliveredRate, 1)})</span></Td>
              <Td>{r.skipped}</Td>
              <Td className="font-medium">{rupees(r.revenue)}</Td>
              <Td>{rupees(r.discountsGiven)}</Td>
            </tr>
          ))}
        </Table>
      </Panel>
    </>
  );
}

function Wastage({ tabs }: { tabs: React.ReactNode }) {
  const to = addDays(istDate(), -1);
  const from = addDays(to, -29);
  const q = useQuery({ queryKey: ['wastage', from, to], queryFn: () => wastageApi.report(from, to) });
  return (
    <>
      <PageHeader title="Reports" badge={<Badge tone="blue">Last 30 days</Badge>} subtitle={`Wastage ${fmtDate(from)} to ${fmtDate(to)} · fresh milk and curd cannot be re-sold the next day`} />
      {tabs}
      {q.isPending ? <Spinner /> : q.isError ? <ErrorBox error={q.error} /> : (() => {
        const w = q.data;
        const returned = w.days.reduce((s, d) => s + d.returnedUnits, 0);
        const recovered = w.days.reduce((s, d) => s + d.recoveredUnits, 0);
        const rows = w.days.map((d) => ({ label: fmtDate(d.date), delivered: d.deliveredUnits, recovered: d.recoveredUnits, wasted: d.wastedUnits }));
        const ndTotal = w.byReason.reduce((s, r) => s + r.units, 0);
        return (
          <>
            <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard icon={Trash2} label="Units wasted" value={w.totals.wasted} tone={w.totals.wasteRate > 0.05 ? 'red' : 'amber'} hint={`${pct(w.totals.wasteRate, 1)} of ${w.totals.packed} packed`} />
              <StatCard icon={IndianRupee} label="Value lost" value={rupees(w.totals.wastedValue)} tone="red" hint="At list price" />
              <StatCard icon={Undo2} label="Came back to hub" value={returned} hint="Not delivered + buffer left over" />
              <StatCard icon={Recycle} label="Recovered" value={recovered} tone="green" hint={`${pct(returned ? recovered / returned : 0)} sold to walk-ins or made into curd`} />
            </div>
            <div className="mb-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
              <Panel title="Units per day" bodyClassName="p-5">
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={rows}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 10 }} interval={3} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="recovered" name="Recovered" stackId="r" fill="#86c791" />
                    <Bar dataKey="wasted" name="Wasted" stackId="r" fill="#dc2626" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </Panel>
              <Panel title="Why units came back" bodyClassName="p-5 space-y-3">
                {w.byReason.map((r) => (
                  <div key={r.reason}>
                    <div className="mb-1 flex justify-between text-sm"><span>{REASON_LABEL[r.reason]}</span><span className="font-medium">{r.units}</span></div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-red-400" style={{ width: `${ndTotal ? (r.units / ndTotal) * 100 : 0}%` }} /></div>
                  </div>
                ))}
                <div className="border-t border-dashed border-slate-200 pt-3 text-sm">
                  <div className="flex justify-between"><span>Procurement buffer left over</span><span className="font-medium">{Math.max(0, returned - ndTotal)}</span></div>
                  <p className="mt-1 text-xs text-slate-500">Lower the buffer in Settings if this is high every day.</p>
                </div>
              </Panel>
            </div>
            <Panel title="By product">
              <Table head={['Product', 'Packed', 'Wasted', 'Waste rate']}>
                {w.byProduct.map((p) => (
                  <tr key={p.productId}>
                    <Td><span className="font-medium">{p.productName}</span> <span className="text-slate-500">{p.unit}</span></Td>
                    <Td>{p.packed}</Td>
                    <Td>{p.wasted}</Td>
                    <Td><Badge tone={p.wasteRate > 0.05 ? 'red' : p.wasteRate > 0.03 ? 'amber' : 'green'} dot>{pct(p.wasteRate, 1)}</Badge></Td>
                  </tr>
                ))}
              </Table>
            </Panel>
          </>
        );
      })()}
    </>
  );
}
