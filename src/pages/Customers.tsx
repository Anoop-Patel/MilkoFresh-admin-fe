import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AlertTriangle, Bike, Flame, Search, Users, Wallet } from 'lucide-react';
import { customersApi, ridersApi } from '../api';
import type { Customer } from '../api/types';
import { Avatar, Badge, Button, Card, Empty, ErrorBox, Input, PageHeader, Panel, Select, Spinner, StatCard, Table, Td, cx } from '../components/ui';
import { fmtFrequency, rupees } from '../lib/format';
import { fmtDate } from '../lib/time';

export const LOW_BALANCE_DAYS = 2;
export const isLow = (c: Customer) => c.dailySubscriptionCost > 0 && c.walletBalance < c.dailySubscriptionCost * LOW_BALANCE_DAYS;

export function CustomersPage() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') ?? '');
  useEffect(() => setSearch(params.get('q') ?? ''), [params]);
  const riderId = params.get('rider') ?? '';
  const lowBalance = params.get('lowBalance') === '1';
  const navigate = useNavigate();

  const riders = useQuery({ queryKey: ['riders'], queryFn: ridersApi.list });
  const q = useQuery({
    queryKey: ['customers', { search, riderId, lowBalance }],
    queryFn: () => customersApi.list({ search, riderId: riderId || undefined, lowBalance: lowBalance || undefined, pageSize: 100 }),
    placeholderData: keepPreviousData,
  });
  const setParam = (k: string, v: string) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    setParams(p, { replace: true });
  };

  return (
    <>
      <PageHeader title="Customers" badge={q.data && <Badge tone="blue">{q.data.total}</Badge>} subtitle="Subscriptions, wallets and routes. Click a customer to track their orders, wallet and complaints." />
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard icon={Users} label="Customers shown" value={q.data?.total ?? '—'} />
        <StatCard icon={Wallet} label="Wallet money held" value={rupees(q.data?.items.reduce((s, c) => s + c.walletBalance, 0) ?? 0)} hint="Prepaid, not yet earned" />
        <StatCard icon={AlertTriangle} label="Low balance" value={q.data?.items.filter(isLow).length ?? 0} tone="amber" hint={`Covers under ${LOW_BALANCE_DAYS} days`} />
      </div>
      <Card className="mb-4 flex flex-wrap items-center gap-3 p-3">
        <div className="relative min-w-60 flex-1">
          <Search className="absolute top-2.5 left-3 size-4 text-slate-400" />
          <Input className="pl-9" placeholder="Search name, phone or address" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select className="w-52" value={riderId} onChange={(e) => setParam('rider', e.target.value)}>
          <option value="">All routes</option>
          {riders.data?.map((r) => <option key={r.id} value={r.id}>{r.routeName} ({r.name})</option>)}
          <option value="none">Not assigned</option>
        </Select>
        <label className={cx('flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm', lowBalance ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-slate-200 text-slate-600')}>
          <input type="checkbox" className="accent-amber-600" checked={lowBalance} onChange={(e) => setParam('lowBalance', e.target.checked ? '1' : '')} />
          Low balance only
        </label>
      </Card>

      <Panel title="All customers">
        {q.isPending ? <Spinner /> : q.isError ? <ErrorBox error={q.error} /> : q.data.items.length === 0 ? <Empty>No customers match.</Empty> : (
          <Table head={['Customer', 'Subscriptions', 'Route', 'Wallet', 'Streak', '']}>
            {q.data.items.map((c) => (
              <tr key={c.id} className="cursor-pointer hover:bg-slate-50" onClick={() => navigate(`/customers/${c.id}`)}>
                <Td>
                  <div className="flex items-center gap-3">
                    <Avatar name={c.name} />
                    <div>
                      <div className="font-medium text-slate-900">{c.name}</div>
                      <div className="text-xs text-slate-500">{c.phone} · {c.area}</div>
                    </div>
                  </div>
                </Td>
                <Td>
                  {c.subscriptions.length === 0 ? <span className="text-slate-400">No subscription</span> : c.subscriptions.map((s) => (
                    <div key={s.id} className="text-sm">
                      {s.productName} {s.unit} × {s.quantity} <span className="text-slate-500">· {fmtFrequency(s.frequency)}</span>
                      {s.status === 'paused' && s.pause && <Badge tone="amber" dot>Paused {fmtDate(s.pause.from)}–{fmtDate(s.pause.to)}</Badge>}
                    </div>
                  ))}
                </Td>
                <Td>{c.riderName ? <span className="inline-flex items-center gap-1.5"><Bike className="size-3.5 text-slate-400" />{c.riderName} <span className="text-slate-400">#{c.routeSequence}</span></span> : <Badge tone="red" dot>Unassigned</Badge>}</Td>
                <Td>
                  <div className={cx('font-medium', isLow(c) && 'text-amber-600')}>{rupees(c.walletBalance)}</div>
                  {isLow(c) && <div className="flex items-center gap-1 text-xs text-amber-600"><AlertTriangle className="size-3" /> Under {LOW_BALANCE_DAYS} days</div>}
                </Td>
                <Td>{c.streakDays > 0 ? <span className="inline-flex items-center gap-1"><Flame className="size-4 text-orange-500" />{c.streakDays}d</span> : '—'}</Td>
                <Td className="text-right"><Button variant="secondary" size="sm">Open</Button></Td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </>
  );
}
