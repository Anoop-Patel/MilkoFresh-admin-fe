import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CalendarHeart, Clock, CloudOff, Lock, Moon, PackagePlus, Plus, Sunrise, Trash2, Wallet } from 'lucide-react';
import { settingsApi } from '../api';
import type { Settings } from '../api/types';
import { Badge, Button, Callout, Card, ErrorBox, IconTile, Input, PageHeader, SectionTitle, Spinner, type Icon } from '../components/ui';
import { useToast } from '../components/toast';
import { fmtTime } from '../lib/time';

/** "20:00" -> "8:00 pm" */
const hhmm = (t: string) => fmtTime(`2000-01-01T${t}:00+05:30`);

export function SettingsPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ['settings'], queryFn: settingsApi.get });
  const [f, setF] = useState<Settings | null>(null);
  useEffect(() => {
    if (q.data) setF(q.data);
  }, [q.data]);

  const m = useMutation({
    mutationFn: () => settingsApi.update(f!),
    onSuccess: (s) => {
      qc.setQueryData(['settings'], s);
      qc.invalidateQueries({ queryKey: ['demand'] });
      qc.invalidateQueries({ queryKey: ['deliveries'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['forecast'] });
      qc.invalidateQueries({ queryKey: ['audit'] });
      toast('Settings saved');
    },
  });

  if (q.isPending || !f) return <Spinner />;
  if (q.isError) return <ErrorBox error={q.error} />;
  const dirty = JSON.stringify(f) !== JSON.stringify(q.data);
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setF({ ...f, [k]: v });

  return (
    <>
      <PageHeader
        title="Settings"
        badge={dirty ? <Badge tone="amber" dot>Unsaved changes</Badge> : <Badge tone="green" dot>Saved</Badge>}
        subtitle="All times are India Standard Time (IST), whatever time zone this browser is in."
        actions={<>
          <Button variant="secondary" onClick={() => setF(q.data)} disabled={!dirty}>Reset</Button>
          <Button onClick={() => m.mutate()} loading={m.isPending} disabled={!dirty}>Save settings</Button>
        </>}
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-4">
          <SettingRow icon={Moon} title="Order cutoff" text="Next-day orders lock at this time. Skips, pauses and add-ons made later apply from the day after tomorrow.">
            <Input type="time" className="w-36" value={f.orderCutoffTime} onChange={(e) => set('orderCutoffTime', e.target.value)} />
          </SettingRow>
          <SettingRow icon={Sunrise} title="Delivery window starts" text="Riders can start marking stops from this time.">
            <Input type="time" className="w-36" value={f.deliveryWindowStart} onChange={(e) => set('deliveryWindowStart', e.target.value)} />
          </SettingRow>
          <SettingRow icon={Lock} title="Rider lockout" text="After this time riders cannot mark a stop delivered. Open stops become not delivered (missed delivery window) and the customer is not charged. Enforced on the server.">
            <Input type="time" className="w-36" value={f.riderLockoutTime} onChange={(e) => set('riderLockoutTime', e.target.value)} />
          </SettingRow>
          <SettingRow icon={Wallet} title="Low balance warning" text="Warn customers when their wallet covers fewer days than this.">
            <div className="flex items-center gap-2">
              <Input type="number" min="1" max="14" className="w-24" value={f.lowBalanceDays} onChange={(e) => set('lowBalanceDays', Number(e.target.value))} />
              <span className="text-sm text-slate-500">days</span>
            </div>
          </SettingRow>
          <SettingRow icon={CloudOff} title="Offline sync grace" text="A rider action captured offline before the lockout is still accepted if the phone syncs within this many minutes after it. Later syncs are rejected and logged.">
            <div className="flex items-center gap-2">
              <Input type="number" min="0" max="120" className="w-24" value={f.offlineSyncGraceMinutes} onChange={(e) => set('offlineSyncGraceMinutes', Number(e.target.value))} />
              <span className="text-sm text-slate-500">min</span>
            </div>
          </SettingRow>
          <SettingRow icon={PackagePlus} title="Procurement buffer" text="Extra stock ordered on top of the demand forecast, for breakage and late add-ons.">
            <div className="flex items-center gap-2">
              <Input type="number" min="0" max="50" className="w-24" value={f.procurementBufferPct} onChange={(e) => set('procurementBufferPct', Number(e.target.value))} />
              <span className="text-sm text-slate-500">%</span>
            </div>
          </SettingRow>
          <Card className="p-5">
            <div className="mb-4 flex flex-wrap items-center gap-4">
              <IconTile icon={CalendarHeart} />
              <div className="min-w-60 flex-1">
                <div className="font-medium text-slate-900">Festivals and holidays</div>
                <div className="mt-0.5 text-sm text-slate-500">The demand forecast adds or removes this share of units on these dates.</div>
              </div>
              <Button variant="secondary" size="sm" onClick={() => set('festivals', [...f.festivals, { date: '', name: '', upliftPct: 10 }])}>
                <Plus className="size-3.5" /> Add date
              </Button>
            </div>
            <div className="space-y-2">
              {[...f.festivals.keys()].map((i) => {
                const fe = f.festivals[i];
                const upd = (patch: Partial<typeof fe>) => set('festivals', f.festivals.map((x, j) => (j === i ? { ...x, ...patch } : x)));
                return (
                  <div key={i} className="flex flex-wrap items-center gap-2">
                    <Input type="date" className="w-44" value={fe.date} onChange={(e) => upd({ date: e.target.value })} />
                    <Input className="min-w-40 flex-1" placeholder="Name" value={fe.name} onChange={(e) => upd({ name: e.target.value })} />
                    <Input type="number" className="w-24" value={fe.upliftPct} onChange={(e) => upd({ upliftPct: Number(e.target.value) })} />
                    <span className="text-sm text-slate-500">%</span>
                    <button className="grid size-8 place-items-center rounded-full text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label="Remove" onClick={() => set('festivals', f.festivals.filter((_, j) => j !== i))}>
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                );
              })}
              {f.festivals.length === 0 && <div className="text-sm text-slate-500">No dates yet.</div>}
            </div>
          </Card>
          {m.isError && <ErrorBox error={m.error} />}
        </div>

        {/* The day, as a step path */}
        <Card className="h-fit p-5">
          <SectionTitle className="mb-4">How a delivery day runs</SectionTitle>
          <ol className="relative space-y-3 before:absolute before:top-4 before:bottom-4 before:left-[15px] before:w-px before:bg-slate-200">
            <Step n={1} time={hhmm(f.orderCutoffTime)} title="Orders lock" text="Demand sheet for tomorrow becomes final. The dairy procures and packs." tone="brand" />
            <Step n={2} time={hhmm(f.deliveryWindowStart)} title="Delivery window opens" text="Riders collect their load and start the route." tone="green" />
            <Step n={3} time={hhmm(f.riderLockoutTime)} title="Rider lockout" text="Open stops close as missed delivery window. No charge to the customer." tone="red" />
          </ol>
          <div className="mt-5">
            <Callout icon={AlertTriangle} tone="amber">
              Changing the cutoff after today's cutoff has passed does not unlock tomorrow's orders: a locked demand sheet stays locked.
            </Callout>
          </div>
        </Card>
      </div>
    </>
  );
}

function SettingRow({ icon, title, text, children }: { icon: Icon; title: string; text: string; children: React.ReactNode }) {
  return (
    <Card className="flex flex-wrap items-center gap-4 p-5">
      <IconTile icon={icon} />
      <div className="min-w-60 flex-1">
        <div className="font-medium text-slate-900">{title}</div>
        <div className="mt-0.5 text-sm text-slate-500">{text}</div>
      </div>
      {children}
    </Card>
  );
}

function Step({ n, time, title, text, tone }: { n: number; time: string; title: string; text: string; tone: 'brand' | 'green' | 'red' }) {
  const ring = { brand: 'text-brand-700', green: 'text-emerald-700', red: 'text-red-700' }[tone];
  return (
    <li className="relative flex gap-3">
      <span className="z-10 grid size-8 shrink-0 place-items-center rounded-full border border-slate-200 bg-white text-xs font-semibold text-slate-600">{n}</span>
      <div className="flex-1 rounded-xl border border-slate-200 p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-semibold text-slate-900">{title}</div>
          <span className={`inline-flex items-center gap-1 text-xs font-medium ${ring}`}><Clock className="size-3.5" />{time}</span>
        </div>
        <div className="mt-0.5 text-xs text-slate-500">{text}</div>
      </div>
    </li>
  );
}
