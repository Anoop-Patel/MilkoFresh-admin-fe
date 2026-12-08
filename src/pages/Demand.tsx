import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bike, CalendarHeart, Download, Lock, Package, ShoppingBasket, TrendingUp, Unlock } from 'lucide-react';
import { demandApi, productsApi } from '../api';
import { Badge, Button, Callout, Card, Empty, ErrorBox, IconTile, PageHeader, Panel, SectionTitle, Spinner, StatCard, Table, Tabs, Td } from '../components/ui';
import { downloadCsv } from '../lib/format';
import { addDays, countdown, fmtDate, fmtDateTime, fmtTime, istDate } from '../lib/time';
import { Link } from 'react-router-dom';
import { useNow } from '../lib/useNow';

export function DemandPage() {
  const now = useNow(30_000);
  // Before cutoff the sheet changes as customers skip / add on, so keep it fresh.
  const q = useQuery({ queryKey: ['demand', 'tomorrow'], queryFn: demandApi.tomorrow, refetchInterval: (query) => (query.state.data?.locked ? false : 15_000) });
  const products = useQuery({ queryKey: ['products'], queryFn: productsApi.list });

  if (q.isPending) return <Spinner />;
  if (q.isError) return <ErrorBox error={q.error} />;
  const d = q.data;
  const pname = (id: string) => {
    const p = products.data?.find((x) => x.id === id);
    return p ? `${p.name} ${p.unit}` : id;
  };

  function exportCsv() {
    downloadCsv(`demand-${d.deliveryDate}.csv`, [
      ['Delivery date', d.deliveryDate, 'Locked', d.locked ? 'yes' : 'no'],
      [],
      ['Product', 'Unit', 'Subscriptions', 'Add-ons', 'Total', 'Skipped / paused'],
      ...d.lines.map((l) => [l.productName, l.unit, l.subscriptionQty, l.addOnQty, l.totalQty, l.skippedQty]),
      [],
      ['Rider', 'Product', 'Qty'],
      ...d.byRider.flatMap((r) => r.lines.map((l) => [r.riderName, pname(l.productId), l.qty])),
    ]);
  }

  return (
    <>
      <PageHeader
        title="Tomorrow's demand"
        badge={d.locked ? <Badge tone="red" dot>Locked</Badge> : <Badge tone="green" dot>Open</Badge>}
        subtitle={`Procurement and packing sheet for ${fmtDate(d.deliveryDate)}`}
        actions={<Button variant="secondary" onClick={exportCsv}><Download className="size-4" /> Export CSV</Button>}
      />

      <div className="mb-6">
      <Callout icon={d.locked ? Lock : Unlock} tone={d.locked ? 'red' : 'green'}>
        {d.locked ? (
          <span><b>Locked</b> at {fmtDateTime(d.lockedAt!)}. These quantities are final; customer changes now apply from the day after.</span>
        ) : (
          <span><b>Still open.</b> Customers can skip, pause or add on until {fmtTime(d.cutoffAt)} ({countdown(d.cutoffAt, now)} left). Numbers update live.</span>
        )}
      </Callout>
      </div>

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard icon={ShoppingBasket} label="Orders" value={d.totalOrders} hint="Customers receiving a delivery" />
        <StatCard icon={Package} label="Units to pack" value={d.lines.reduce((s, l) => s + l.totalQty, 0)} hint={`${d.lines.length} products`} />
        <StatCard icon={Bike} label="Routes" value={d.byRider.length} hint="Packing lists below" />
      </div>

      <Panel title="Totals by product" className="mb-6">
        {d.lines.length === 0 ? (
          <Empty>No orders for tomorrow.</Empty>
        ) : (
          <Table head={['Product', 'Subscriptions', 'Add-ons', 'Total to pack', 'Skipped / paused']}>
            {d.lines.map((l) => (
              <tr key={l.productId}>
                <Td><span className="font-medium">{l.productName}</span> <span className="text-slate-500">{l.unit}</span></Td>
                <Td>{l.subscriptionQty}</Td>
                <Td>{l.addOnQty}</Td>
                <Td className="text-base font-semibold">{l.totalQty}</Td>
                <Td className="text-slate-500">{l.skippedQty || '—'}</Td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>

      <Forecast />

      <SectionTitle className="mb-3">Packing by rider</SectionTitle>
      <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {d.byRider.map((r) => (
          <Card key={r.riderId} className="p-5">
            <div className="mb-4 flex items-center gap-3">
              <IconTile icon={Bike} size="sm" />
              <div className="font-medium">{r.riderName}</div>
            </div>
            <ul className="space-y-1.5 text-sm">
              {r.lines.map((l) => (
                <li key={l.productId} className="flex justify-between border-b border-dashed border-slate-100 pb-1.5 last:border-0">
                  <span>{pname(l.productId)}</span>
                  <span className="font-semibold">{l.qty}</span>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </>
  );
}

/** What to procure: committed orders plus expected late changes, sign-ups, festivals and a buffer */
function Forecast() {
  const today = istDate();
  const dates = Array.from({ length: 7 }, (_, i) => addDays(today, i + 1));
  const [date, setDate] = useState(dates[0]);
  const q = useQuery({ queryKey: ['forecast', date], queryFn: () => demandApi.forecast(date) });
  const f = q.data;
  const sign = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '—');

  return (
    <Panel
      className="mb-6"
      title={<span className="inline-flex items-center gap-2"><TrendingUp className="size-4" /> Procurement forecast</span>}
      action={
        <Tabs
          value={date}
          onChange={setDate}
          tabs={dates.map((d, i) => ({ key: d, label: i === 0 ? 'Tomorrow' : fmtDate(d).split(',')[0] + ' ' + d.slice(8) }))}
        />
      }
    >
      {q.isPending ? <Spinner /> : q.isError ? <div className="p-5"><ErrorBox error={q.error} /></div> : f && (
        <>
          <div className="flex flex-wrap items-center gap-2 px-5 pt-4">
            <span className="text-sm font-medium text-slate-800">{fmtDate(f.deliveryDate)}</span>
            {f.locked ? <Badge tone="red" dot>Locked</Badge> : <Badge tone="green" dot>Open</Badge>}
            {f.festival && <Badge tone="amber"><CalendarHeart className="size-3" /> {f.festival.name} {f.festival.upliftPct > 0 ? '+' : ''}{f.festival.upliftPct}%</Badge>}
            <Badge tone="gray">Buffer {f.bufferPct}%</Badge>
            <Link to="/settings" className="ml-auto text-xs text-brand-700 hover:underline">Edit festivals and buffer</Link>
          </div>
          <Table head={['Product', 'Committed', 'Late add-ons', 'New sign-ups', 'Expected skips', 'Festival', 'Forecast', 'Order from dairy']}>
            {f.lines.map((l) => (
              <tr key={l.productId}>
                <Td><span className="font-medium">{l.productName}</span> <span className="text-slate-500">{l.unit}</span></Td>
                <Td>{l.committed}</Td>
                <Td className="text-emerald-700">{sign(l.expectedLateAddOns)}</Td>
                <Td className="text-emerald-700">{sign(l.newSignups)}</Td>
                <Td className="text-red-600">{sign(-l.expectedSkips)}</Td>
                <Td className={l.festivalAdjustment ? 'text-amber-700' : 'text-slate-400'}>{sign(l.festivalAdjustment)}</Td>
                <Td className="font-medium">{l.forecast}</Td>
                <Td><span className="rounded-lg bg-brand-50 px-2.5 py-1 text-base font-semibold text-brand-700">{l.recommendedProcure}</span></Td>
              </tr>
            ))}
          </Table>
          <ul className="space-y-1 border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
            {f.notes.map((n) => <li key={n}>• {n}</li>)}
          </ul>
        </>
      )}
    </Panel>
  );
}
