import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { reportsApi } from '../api';
import { Badge, ErrorBox, PageHeader, Panel, Spinner, StatCard, Table, Td } from '../components/ui';
import { IndianRupee, ListChecks, Tag, XCircle } from 'lucide-react';
import { pct, rupees } from '../lib/format';
import { addDays, fmtDate, istDate } from '../lib/time';

export function ReportsPage() {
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
