import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Banknote, Clock, CloudOff, Flame, Milk, RefreshCw, ShieldCheck, Trophy, Wallet } from 'lucide-react';
import { ridersApi } from '../api';
import type { RiderShift, RiderSyncEvent, SyncDecision } from '../api/types';
import { Avatar, Badge, Button, Callout, Card, Empty, ErrorBox, IconTile, Input, PageHeader, Panel, Spinner, StatCard, Table, Tabs, Td, cx, type Tone } from '../components/ui';
import { pct, rupees } from '../lib/format';
import { addDays, fmtDate, fmtDateTime, fmtTime, istDate } from '../lib/time';

type Tab = 'shifts' | 'leaderboard' | 'sync';

export function RiderOpsPage() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'shifts';
  const [date, setDate] = useState(istDate());
  const setTab = (t: Tab) => setParams(t === 'shifts' ? {} : { tab: t }, { replace: true });

  return (
    <>
      <PageHeader
        title="Rider performance"
        subtitle="Cash and bottles to settle, who finishes early, and what the rider app synced late"
        actions={tab !== 'leaderboard' && (
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => setDate(addDays(date, -1))}>‹ Prev</Button>
            <Input type="date" className="w-40" value={date} max={istDate()} onChange={(e) => e.target.value && setDate(e.target.value)} />
            <Button variant="ghost" size="sm" onClick={() => setDate(addDays(date, 1))} disabled={date >= istDate()}>Next ›</Button>
          </div>
        )}
      />
      <div className="mb-6">
        <Tabs<Tab>
          value={tab}
          onChange={setTab}
          tabs={[
            { key: 'shifts', label: 'Cash & bottles', icon: Banknote },
            { key: 'leaderboard', label: 'Leaderboard', icon: Trophy },
            { key: 'sync', label: 'Offline sync log', icon: CloudOff },
          ]}
        />
      </div>
      {tab === 'shifts' && <Shifts date={date} />}
      {tab === 'leaderboard' && <Leaderboard />}
      {tab === 'sync' && <SyncLog date={date} />}
    </>
  );
}

// ---------- Cash & bottles per rider ----------
function Shifts({ date }: { date: string }) {
  const q = useQuery({ queryKey: ['shifts', date], queryFn: () => ridersApi.shifts(date), refetchInterval: date === istDate() ? 15_000 : false });
  if (q.isPending) return <Spinner />;
  if (q.isError) return <ErrorBox error={q.error} />;
  const s = q.data;
  const sum = (k: keyof RiderShift) => s.reduce((a, x) => a + (x[k] as number), 0);
  const cashShort = sum('codDue') - sum('codCollected');
  const bottlesShort = sum('bottlesDue') - sum('bottlesCollected');

  return (
    <>
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Banknote} label="Cash to collect from riders" value={rupees(sum('codCollected'))} hint={`of ${rupees(sum('codDue'))} due from COD customers`} tone="green" />
        <StatCard icon={Wallet} label="Cash short" value={rupees(cashShort)} tone={cashShort > 0 ? 'red' : undefined} hint="Customer did not pay at the door" />
        <StatCard icon={Milk} label="Bottles returned" value={`${sum('bottlesCollected')} / ${sum('bottlesDue')}`} hint="Glass bottles back to the hub" />
        <StatCard icon={AlertTriangle} label="Bottles missing" value={bottlesShort} tone={bottlesShort > 0 ? 'amber' : undefined} hint="Follow up on the next delivery" />
      </div>
      <Panel title={`Shift settlement · ${fmtDate(date)}`}>
        {s.length === 0 ? <Empty>No active riders.</Empty> : (
          <Table head={['Rider', 'Stops', 'Started', 'Finished', 'Cash (COD)', 'Bottles', 'Status']}>
            {s.map((r) => {
              const short = r.codDue - r.codCollected;
              const bshort = r.bottlesDue - r.bottlesCollected;
              return (
                <tr key={r.riderId}>
                  <Td>
                    <div className="flex items-center gap-3">
                      <Avatar name={r.riderName} size="sm" />
                      <div>
                        <div className="font-medium">{r.riderName}</div>
                        <div className="text-xs text-slate-500">{r.routeName}</div>
                      </div>
                    </div>
                  </Td>
                  <Td>
                    <span className="font-medium">{r.delivered}</span><span className="text-slate-400"> / {r.stops}</span>
                    {r.notDelivered > 0 && <div className="text-xs text-red-600">{r.notDelivered} not delivered</div>}
                  </Td>
                  <Td className="text-slate-600">{fmtTime(r.startedAt)}</Td>
                  <Td>
                    {r.finishedAt ? (
                      <>
                        <div>{fmtTime(r.finishedAt)}</div>
                        <div className={cx('text-xs', (r.minutesBeforeLockout ?? 0) >= 15 ? 'text-emerald-600' : 'text-amber-600')}>{r.minutesBeforeLockout} min before lockout</div>
                      </>
                    ) : <Badge tone="amber" dot>{r.pending} pending</Badge>}
                  </Td>
                  <Td>
                    {r.codDue ? (
                      <>
                        <div className="font-medium">{rupees(r.codCollected)} <span className="text-xs font-normal text-slate-400">/ {rupees(r.codDue)}</span></div>
                        {short > 0 && <div className="text-xs text-red-600">{rupees(short)} short</div>}
                      </>
                    ) : <span className="text-slate-400">No COD stops</span>}
                  </Td>
                  <Td>
                    <div className="font-medium">{r.bottlesCollected} <span className="text-xs font-normal text-slate-400">/ {r.bottlesDue}</span></div>
                    {bshort > 0 && <div className="text-xs text-amber-600">{bshort} not returned</div>}
                  </Td>
                  <Td>
                    {r.pending > 0 ? <Badge tone="amber" dot>On route</Badge> : short > 0 || bshort > 0 ? <Badge tone="red" dot>Check at hub</Badge> : <Badge tone="green" dot>Settled</Badge>}
                  </Td>
                </tr>
              );
            })}
          </Table>
        )}
      </Panel>
    </>
  );
}

// ---------- Leaderboard ----------
const MEDAL = ['bg-amber-100 text-amber-700 ring-amber-200', 'bg-slate-100 text-slate-600 ring-slate-200', 'bg-orange-100 text-orange-700 ring-orange-200'];
function Leaderboard() {
  const [days, setDays] = useState(30);
  const q = useQuery({ queryKey: ['leaderboard', days], queryFn: () => ridersApi.leaderboard(days) });
  if (q.isPending) return <Spinner />;
  if (q.isError) return <ErrorBox error={q.error} />;
  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Callout icon={Trophy} tone="green">
          Riders earn a point for each day they finish <b>15 minutes or more before the lockout</b>. Ties go to the bigger average lead. Shown to riders in their app.
        </Callout>
      </div>
      <div className="mb-4 flex justify-end">
        <Tabs<string> value={String(days)} onChange={(k) => setDays(Number(k))} tabs={[{ key: '7', label: '7 days' }, { key: '30', label: '30 days' }, { key: '60', label: '60 days' }]} />
      </div>
      {q.data.length === 0 ? <Card><Empty>No finished shifts in this period.</Empty></Card> : (
        <div className="grid gap-4 lg:grid-cols-2">
          {q.data.map((r) => (
            <Card key={r.riderId} className="p-5">
              <div className="flex items-center gap-4">
                <span className={cx('grid size-11 place-items-center rounded-full text-lg font-bold ring-4', MEDAL[r.rank - 1] ?? 'bg-slate-50 text-slate-500 ring-slate-100')}>{r.rank}</span>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-slate-900">{r.riderName}</div>
                  <div className="text-sm text-slate-500">{r.routeName}</div>
                </div>
                {r.streak > 0 && <Badge tone="amber"><Flame className="size-3" /> {r.streak} day streak</Badge>}
              </div>
              <div className="mt-5 grid grid-cols-3 gap-3">
                <Metric label="Early finishes" value={`${r.earlyFinishDays} / ${r.daysWorked}`} />
                <Metric label="Avg before lockout" value={`${r.avgMinutesBeforeLockout} min`} />
                <Metric label="Delivered" value={pct(r.deliveryRate, 1)} />
              </div>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-brand-500" style={{ width: `${(r.earlyFinishDays / Math.max(1, r.daysWorked)) * 100}%` }} />
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
const Metric = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2">
    <div className="text-[11px] text-slate-500">{label}</div>
    <div className="font-semibold text-slate-900">{value}</div>
  </div>
);

// ---------- Offline sync log ----------
export const DECISION: Record<SyncDecision, { label: string; tone: Tone }> = {
  accepted: { label: 'Accepted', tone: 'green' },
  accepted_late: { label: 'Accepted late', tone: 'amber' },
  rejected_late: { label: 'Rejected: too late', tone: 'red' },
  duplicate: { label: 'Duplicate ignored', tone: 'gray' },
  rejected_conflict: { label: 'Rejected: conflict', tone: 'red' },
};
type Filter = 'issues' | 'offline' | 'all';
function SyncLog({ date }: { date: string }) {
  const [filter, setFilter] = useState<Filter>('issues');
  const q = useQuery({ queryKey: ['sync-events', date], queryFn: () => ridersApi.syncEvents({ date }), refetchInterval: date === istDate() ? 15_000 : false });
  if (q.isPending) return <Spinner />;
  if (q.isError) return <ErrorBox error={q.error} />;
  const all = q.data;
  const isIssue = (e: RiderSyncEvent) => e.decision !== 'accepted' || Math.abs(e.clockSkewSeconds) > 60;
  const rows = filter === 'all' ? all : filter === 'offline' ? all.filter((e) => e.queuedOffline) : all.filter(isIssue);
  const count = (d: SyncDecision) => all.filter((e) => e.decision === d).length;

  return (
    <>
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={ShieldCheck} label="Actions received" value={all.length} hint={`${all.filter((e) => e.queuedOffline).length} came from the offline queue`} />
        <StatCard icon={Clock} label="Accepted late" value={count('accepted_late')} tone={count('accepted_late') ? 'amber' : undefined} hint="Captured before lockout, inside grace" />
        <StatCard icon={AlertTriangle} label="Rejected" value={count('rejected_late') + count('rejected_conflict')} tone={count('rejected_late') + count('rejected_conflict') ? 'red' : undefined} hint="Stop not charged; check with rider" />
        <StatCard icon={RefreshCw} label="Duplicates ignored" value={count('duplicate')} hint="Retries with the same action id" />
      </div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs<Filter>
          value={filter}
          onChange={setFilter}
          tabs={[
            { key: 'issues', label: 'Needs a look', count: all.filter(isIssue).length },
            { key: 'offline', label: 'Offline only', count: all.filter((e) => e.queuedOffline).length },
            { key: 'all', label: 'All', count: all.length },
          ]}
        />
        <span className="text-xs text-slate-500">Times are corrected for each phone's clock using the offset measured on its last online request.</span>
      </div>
      <Panel title={`Rider app actions · ${fmtDate(date)}`}>
        {rows.length === 0 ? <Empty>Nothing here. Every action synced on time.</Empty> : (
          <Table head={['Received', 'Rider', 'Customer', 'Action', 'Phone time → corrected', 'Decision']}>
            {rows.map((e) => (
              <tr key={e.id}>
                <Td className="whitespace-nowrap text-slate-600">{fmtDateTime(e.receivedAt)}</Td>
                <Td>{e.riderName}</Td>
                <Td>
                  <div className="font-medium">{e.customerName}</div>
                  <div className="font-mono text-[11px] text-slate-400">{e.actionId}</div>
                </Td>
                <Td>
                  <span className="capitalize">{e.action.replace('_', ' ')}</span>
                  {e.queuedOffline && <div className="mt-1"><Badge tone="gray"><CloudOff className="size-3" /> Offline</Badge></div>}
                </Td>
                <Td className="whitespace-nowrap">
                  <span className={cx(Math.abs(e.clockSkewSeconds) > 60 && 'text-amber-600 line-through decoration-amber-300')}>{fmtTime(e.deviceTime)}</span>
                  {' → '}
                  <span className="font-medium">{fmtTime(e.correctedTime)}</span>
                  {Math.abs(e.clockSkewSeconds) > 60 && <div className="text-xs text-amber-600">clock {e.clockSkewSeconds > 0 ? '+' : '−'}{Math.round(Math.abs(e.clockSkewSeconds) / 60)} min</div>}
                </Td>
                <Td className="max-w-sm">
                  <Badge tone={DECISION[e.decision].tone} dot>{DECISION[e.decision].label}</Badge>
                  <div className="mt-1 text-xs text-slate-500">{e.reason}</div>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
      <div className="mt-4 flex items-start gap-3">
        <IconTile icon={CloudOff} size="sm" />
        <p className="text-sm text-slate-500">
          The rider app saves each tap with a unique action id and the phone's time, then retries until the server answers. The server decides using its own clock: before the lockout it is accepted; captured before but received after, it is accepted only within the grace set in Settings.
        </p>
      </div>
    </>
  );
}
