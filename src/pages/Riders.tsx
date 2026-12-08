import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Bike, Phone, Plus, Route, Users, X } from 'lucide-react';
import { customersApi, ridersApi } from '../api';
import type { Rider, RiderInput, RouteStop } from '../api/types';
import { Avatar, Badge, Button, ErrorBox, Field, Input, Modal, PageHeader, Panel, SectionTitle, Spinner, StatCard, Table, Td, Toggle } from '../components/ui';
import { useToast } from '../components/toast';

export function RidersPage() {
  const q = useQuery({ queryKey: ['riders'], queryFn: ridersApi.list });
  const [adding, setAdding] = useState(false);
  const [routeFor, setRouteFor] = useState<Rider | null>(null);
  const qc = useQueryClient();
  const toast = useToast();
  const toggle = useMutation({
    mutationFn: (r: Rider) => ridersApi.update(r.id, { isActive: !r.isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['riders'] }),
    onError: (e) => toast(e.message, 'error'),
  });

  return (
    <>
      <PageHeader
        title="Riders & routes"
        subtitle="Route changes apply from the next order that is not yet locked; today's route is already fixed."
        actions={<Button onClick={() => setAdding(true)}><Plus className="size-4" /> Add rider</Button>}
      />
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard icon={Bike} label="Riders" value={q.data?.length ?? '—'} hint={`${q.data?.filter((r) => r.isActive).length ?? 0} active`} />
        <StatCard icon={Route} label="Routes" value={new Set(q.data?.map((r) => r.routeName)).size} />
        <StatCard icon={Users} label="Customers on routes" value={q.data?.reduce((s, r) => s + r.customerCount, 0) ?? 0} />
      </div>
      <Panel title="Riders">
        {q.isPending ? <Spinner /> : q.isError ? <ErrorBox error={q.error} /> : (
          <Table head={['Rider', 'Route', 'Customers', 'Status', '']}>
            {q.data.map((r) => (
              <tr key={r.id}>
                <Td>
                  <div className="flex items-center gap-3">
                    <Avatar name={r.name} />
                    <div>
                      <div className="font-medium text-slate-900">{r.name}</div>
                      <div className="flex items-center gap-1 text-xs text-slate-500"><Phone className="size-3" />{r.phone}</div>
                    </div>
                  </div>
                </Td>
                <Td><span className="inline-flex items-center gap-1.5"><Route className="size-4 text-slate-400" />{r.routeName}</span></Td>
                <Td><Badge tone="blue">{r.customerCount} stops</Badge></Td>
                <Td><Toggle checked={r.isActive} onChange={() => toggle.mutate(r)} label={r.isActive ? 'Active' : 'Inactive'} /></Td>
                <Td className="text-right">
                  <Button variant="secondary" size="sm" onClick={() => setRouteFor(r)}><Route className="size-3.5" /> Edit route</Button>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
      {adding && <AddRider onClose={() => setAdding(false)} />}
      {routeFor && <RouteEditor rider={routeFor} onClose={() => setRouteFor(null)} />}
    </>
  );
}

function AddRider({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [f, setF] = useState<RiderInput>({ name: '', phone: '', routeName: '', isActive: true });
  const valid = f.name.trim() && /^\d{10}$/.test(f.phone) && f.routeName.trim();
  const m = useMutation({
    mutationFn: () => ridersApi.create({ ...f, name: f.name.trim(), routeName: f.routeName.trim() }),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['riders'] });
      toast(`${r.name} added. They sign in with ${r.phone}.`);
      onClose();
    },
  });
  return (
    <Modal open onClose={onClose} title="Add rider" footer={<>
      <Button variant="secondary" onClick={onClose}>Cancel</Button>
      <Button onClick={() => m.mutate()} loading={m.isPending} disabled={!valid}>Add rider</Button>
    </>}>
      <div className="space-y-4">
        <Field label="Name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Phone" hint="10 digits. The rider signs in with this number and OTP.">
          <Input inputMode="numeric" maxLength={10} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value.replace(/\D/g, '') })} />
        </Field>
        <Field label="Route name"><Input value={f.routeName} onChange={(e) => setF({ ...f, routeName: e.target.value })} placeholder="e.g. Worli Sea Face" /></Field>
        {m.isError && <ErrorBox error={m.error} />}
      </div>
    </Modal>
  );
}

function RouteEditor({ rider, onClose }: { rider: Rider; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const route = useQuery({ queryKey: ['route', rider.id], queryFn: () => ridersApi.route(rider.id) });
  const all = useQuery({ queryKey: ['customers', 'all'], queryFn: () => customersApi.list({ pageSize: 500 }) });
  const [stops, setStops] = useState<RouteStop[] | null>(null);
  const [filter, setFilter] = useState('');
  useEffect(() => {
    if (route.data && stops === null) setStops(route.data.stops);
  }, [route.data, stops]);

  const save = useMutation({
    mutationFn: () => ridersApi.assignRoute(rider.id, { customerIds: stops!.map((s) => s.customerId) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['riders'] });
      qc.invalidateQueries({ queryKey: ['customers'] });
      qc.invalidateQueries({ queryKey: ['route'] });
      toast(`Route saved: ${stops!.length} stops`);
      onClose();
    },
  });

  const move = (i: number, d: -1 | 1) =>
    setStops((s) => {
      const n = [...s!];
      [n[i], n[i + d]] = [n[i + d], n[i]];
      return n;
    });
  const onRoute = new Set(stops?.map((s) => s.customerId));
  const candidates = (all.data?.items ?? []).filter(
    (c) => !onRoute.has(c.id) && (c.name.toLowerCase().includes(filter.toLowerCase()) || c.area.toLowerCase().includes(filter.toLowerCase())),
  );

  return (
    <Modal open wide onClose={onClose} title={`Route: ${rider.routeName} (${rider.name})`} footer={<>
      <Button variant="secondary" onClick={onClose}>Cancel</Button>
      <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!stops}>Save route</Button>
    </>}>
      {!stops || all.isPending ? <Spinner /> : (
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <SectionTitle className="mb-2">Stops in order · {stops.length}</SectionTitle>
            <ol className="space-y-1.5">
              {stops.map((s, i) => (
                <li key={s.customerId} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full border border-slate-200 text-xs text-slate-500">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{s.customerName}</div>
                    <div className="truncate text-xs text-slate-500">{s.address}</div>
                  </div>
                  <button disabled={i === 0} onClick={() => move(i, -1)} className="rounded p-1 hover:bg-slate-100 disabled:opacity-30" aria-label="Move up"><ArrowUp className="size-4" /></button>
                  <button disabled={i === stops.length - 1} onClick={() => move(i, 1)} className="rounded p-1 hover:bg-slate-100 disabled:opacity-30" aria-label="Move down"><ArrowDown className="size-4" /></button>
                  <button onClick={() => setStops(stops.filter((x) => x.customerId !== s.customerId))} className="rounded p-1 text-red-500 hover:bg-red-50" aria-label="Remove"><X className="size-4" /></button>
                </li>
              ))}
            </ol>
          </div>
          <div>
            <SectionTitle className="mb-2">Add customers</SectionTitle>
            <Input placeholder="Filter by name or area" value={filter} onChange={(e) => setFilter(e.target.value)} className="mb-2" />
            <ul className="max-h-96 space-y-1.5 overflow-y-auto">
              {candidates.map((c) => (
                <li key={c.id} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{c.name}</div>
                    <div className="truncate text-xs text-slate-500">{c.address}</div>
                  </div>
                  {c.riderName ? <Badge>{c.riderName}</Badge> : <Badge tone="red">Unassigned</Badge>}
                  <Button size="sm" variant="secondary" onClick={() => setStops([...stops, { customerId: c.id, customerName: c.name, address: c.address, area: c.area, sequence: stops.length + 1 }])}>Add</Button>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-slate-500">Adding a customer who is on another route moves them to this one.</p>
          </div>
          {save.isError && <div className="md:col-span-2"><ErrorBox error={save.error} /></div>}
        </div>
      )}
    </Modal>
  );
}
