import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Camera, CheckCircle2, ChevronDown, ChevronRight, Clock, CloudOff, ListChecks, Lock, MapPin, RefreshCw, Truck, XCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { deliveriesApi } from '../api';
import type { DeliveryStatus, NotDeliveredReason, ProofOfDelivery } from '../api/types';
import { rupees } from '../lib/format';
import { Badge, Button, Callout, Card, ErrorBox, IconTile, PageHeader, Spinner, StatCard, Table, Td } from '../components/ui';
import { countdown, fmtDate, fmtTime } from '../lib/time';
import { useNow } from '../lib/useNow';
import { ProgressBar } from './Dashboard';

export const REASON_LABEL: Record<NotDeliveredReason, string> = {
  customer_unavailable: 'Customer unavailable',
  gate_locked: 'Gate locked',
  address_not_found: 'Address not found',
  missed_delivery_window: 'Missed delivery window',
};
const STATUS_TONE: Record<DeliveryStatus, 'green' | 'amber' | 'red' | 'gray'> = {
  delivered: 'green',
  pending: 'amber',
  not_delivered: 'red',
  skipped: 'gray',
};

export function DeliveriesPage() {
  const now = useNow(15_000);
  // Polls so counts update as riders work. Swap for websockets/SSE later if needed.
  const q = useQuery({ queryKey: ['deliveries', 'today'], queryFn: deliveriesApi.today, refetchInterval: 10_000 });
  const [open, setOpen] = useState<string | null>(null);

  if (q.isPending) return <Spinner />;
  if (q.isError) return <ErrorBox error={q.error} />;
  const t = q.data;
  const sum = (k: 'total' | 'delivered' | 'pending' | 'notDelivered') => t.routes.reduce((s, r) => s + r[k], 0);
  const left = countdown(t.lockoutAt, now);

  return (
    <>
      <PageHeader
        title="Today's deliveries"
        badge={t.locked ? <Badge tone="gray" dot>Locked</Badge> : <Badge tone="green" dot>In progress</Badge>}
        subtitle={`${fmtDate(t.date)} · updates every 10 seconds`}
        actions={
          <Button variant="secondary" onClick={() => q.refetch()} loading={q.isFetching}>
            <RefreshCw className="size-4" /> Refresh
          </Button>
        }
      />
      <div className="mb-6">
        <Callout icon={t.locked ? Lock : Clock} tone={t.locked ? 'slate' : 'green'}>
          {t.locked ? (
            <><b>Rider lockout passed at {fmtTime(t.lockoutAt)}.</b> Open stops were marked “missed delivery window” and those customers were not charged.</>
          ) : (
            <><b>Riders can mark stops until {fmtTime(t.lockoutAt)}</b> ({left} left). After that the server closes every open stop as missed.</>
          )}
        </Callout>
      </div>
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={ListChecks} label="Planned stops" value={sum('total')} hint={`${t.routes.length} routes`} />
        <StatCard icon={CheckCircle2} label="Delivered" value={sum('delivered')} tone="green" />
        <StatCard icon={Clock} label="Pending" value={sum('pending')} tone="amber" />
        <StatCard icon={XCircle} label="Not delivered" value={sum('notDelivered')} tone="red" />
      </div>

      <div className="space-y-4">
        {t.routes.map((r) => (
          <Card key={r.riderId}>
            <button className="flex w-full items-center gap-4 px-5 py-4 text-left" onClick={() => setOpen(open === r.riderId ? null : r.riderId)}>
              {open === r.riderId ? <ChevronDown className="size-4 text-slate-400" /> : <ChevronRight className="size-4 text-slate-400" />}
              <IconTile icon={Truck} size="sm" />
              <div className="w-52">
                <div className="font-medium">{r.routeName}</div>
                <div className="text-xs text-slate-500">{r.riderName} · last update {fmtTime(r.lastActivityAt)}</div>
              </div>
              <ProgressBar total={r.total} delivered={r.delivered} failed={r.notDelivered} />
              <div className="flex w-60 justify-end gap-1.5">
                <Badge tone="green" dot>{r.delivered}</Badge>
                <Badge tone="amber" dot>{r.pending}</Badge>
                <Badge tone="red" dot>{r.notDelivered}</Badge>
                <span className="text-xs text-slate-500">of {r.total}</span>
              </div>
            </button>
            {open === r.riderId && <RouteStops riderId={r.riderId} />}
          </Card>
        ))}
      </div>
    </>
  );
}

function RouteStops({ riderId }: { riderId: string }) {
  const q = useQuery({ queryKey: ['deliveries', 'today', riderId], queryFn: () => deliveriesApi.routeStops(riderId), refetchInterval: 10_000 });
  if (q.isPending) return <Spinner />;
  if (q.isError) return <ErrorBox error={q.error} />;
  return (
    <div className="border-t border-slate-200">
      <Table head={['#', 'Customer', 'Items', 'Status', 'Proof', 'Bottles back', 'Cash (COD)', 'Time']}>
        {q.data.map((s) => (
          <tr key={s.orderId}>
            <Td><span className="grid size-7 place-items-center rounded-full border border-slate-200 text-xs text-slate-500">{s.sequence}</span></Td>
            <Td>
              <Link to={`/customers/${s.customerId}`} className="font-medium hover:text-brand-700 hover:underline">{s.customerName}</Link>
              <div className="text-xs text-slate-500">{s.address}</div>
            </Td>
            <Td>{s.items.map((i) => `${i.productName} ${i.unit} × ${i.qty}`).join(', ')}</Td>
            <Td>
              <Badge tone={STATUS_TONE[s.status]} dot>{s.status.replace('_', ' ')}</Badge>
              {s.reason && <div className="mt-1 text-xs text-slate-500">{REASON_LABEL[s.reason]}</div>}
            </Td>
            <Td><Proof proof={s.proof} /></Td>
            <Td>{s.bottlesCollected !== undefined && s.status === 'delivered' ? s.bottlesCollected : <span className="text-slate-300">—</span>}</Td>
            <Td>
              {s.cashDue ? (
                <span className={s.cashCollected === s.cashDue ? 'text-emerald-700' : s.status === 'delivered' ? 'font-medium text-red-600' : 'text-slate-500'}>
                  {rupees(s.cashCollected ?? 0)} <span className="text-xs text-slate-400">/ {rupees(s.cashDue)}</span>
                </span>
              ) : <span className="text-slate-300">—</span>}
            </Td>
            <Td className="text-slate-500">
              {fmtTime(s.markedAt)}
              {s.syncedOffline && <div className="mt-1"><Badge tone="amber"><CloudOff className="size-3" /> Synced later</Badge></div>}
            </Td>
          </tr>
        ))}
      </Table>
    </div>
  );
}

/** Proof captured by the rider app: a photo or a GPS fix at the doorstep */
export function Proof({ proof }: { proof?: ProofOfDelivery }) {
  if (!proof) return <span className="text-slate-300">—</span>;
  if (proof.kind === 'photo' && proof.photoUrl)
    return (
      <a href={proof.photoUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm text-brand-700 hover:underline">
        <Camera className="size-4" /> Photo
      </a>
    );
  return (
    <a
      href={`https://www.openstreetmap.org/?mlat=${proof.lat}&mlon=${proof.lng}#map=18/${proof.lat}/${proof.lng}`}
      target="_blank"
      rel="noreferrer"
      title={`${proof.lat?.toFixed(5)}, ${proof.lng?.toFixed(5)}`}
      className="inline-flex items-center gap-1.5 text-sm text-brand-700 hover:underline"
    >
      <MapPin className="size-4" /> GPS{proof.accuracyM ? ` ±${proof.accuracyM} m` : ''}
    </a>
  );
}
