import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bike, Bot, ChevronDown, ChevronRight, Download, History, Search, ShieldCheck, Smartphone, UserCog } from 'lucide-react';
import { auditApi } from '../api';
import type { ActorType, AuditEvent } from '../api/types';
import { Badge, Button, Card, Empty, ErrorBox, IconTile, Input, PageHeader, Select, Spinner, StatCard, Tabs, type Icon, type Tone } from '../components/ui';
import { downloadCsv } from '../lib/format';
import { addDays, fmtDate, fmtTime, istDate } from '../lib/time';

const ACTOR: Record<ActorType, { icon: Icon; tone: Tone; label: string }> = {
  admin: { icon: UserCog, tone: 'blue', label: 'Admin' },
  system: { icon: Bot, tone: 'gray', label: 'System' },
  rider: { icon: Bike, tone: 'amber', label: 'Rider' },
  customer: { icon: Smartphone, tone: 'green', label: 'Customer' },
};
/** Where an entity opens in the admin */
const entityLink = (e: AuditEvent['entity']) =>
  e.type === 'customer' ? `/customers/${e.id}` : e.type === 'product' ? '/products' : e.type === 'offer' ? '/offers' : e.type === 'rider' ? '/riders'
    : e.type === 'complaint' ? '/complaints' : e.type === 'milestone' ? '/loyalty' : e.type === 'settings' ? (e.id === 'growth' ? '/loyalty?tab=referrals' : '/settings') : null;

const show = (v: unknown) => (v === null || v === undefined ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));

export function AuditPage() {
  const [actor, setActor] = useState<ActorType | 'all'>('all');
  const [area, setArea] = useState('all');
  const [search, setSearch] = useState('');
  const [days, setDays] = useState('30');
  const from = addDays(istDate(), -Number(days) + 1);
  const q = useQuery({ queryKey: ['audit', from], queryFn: () => auditApi.list({ from }) });
  const [open, setOpen] = useState<string | null>(null);

  const all = q.data ?? [];
  const areas = useMemo(() => [...new Set(all.map((e) => e.action.split('.')[0]))].sort(), [all]);
  const rows = all.filter(
    (e) =>
      (actor === 'all' || e.actor.type === actor) &&
      (area === 'all' || e.action.startsWith(`${area}.`)) &&
      (!search || `${e.summary} ${e.entity.label} ${e.actor.name}`.toLowerCase().includes(search.toLowerCase())),
  );
  // Group by IST day
  const groups = rows.reduce<Record<string, AuditEvent[]>>((g, e) => ((g[e.at.slice(0, 10)] ??= []).push(e), g), {});

  return (
    <>
      <PageHeader
        title="Audit log"
        subtitle="Every change to money, prices, routes, rules and customer plans: who, when, and what changed. Read only."
        actions={
          <Button variant="secondary" disabled={!rows.length} onClick={() => downloadCsv(`audit-${from}-${istDate()}.csv`, [
            ['Time', 'Actor type', 'Actor', 'Action', 'Entity', 'Summary', 'Changes'],
            ...rows.map((e) => [e.at, e.actor.type, e.actor.name, e.action, `${e.entity.type}:${e.entity.label}`, e.summary, (e.changes ?? []).map((c) => `${c.field}: ${show(c.from)} -> ${show(c.to)}`).join('; ')]),
          ])}>
            <Download className="size-4" /> Export CSV
          </Button>
        }
      />
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={History} label="Events" value={all.length} hint={`Last ${days} days`} />
        <StatCard icon={UserCog} label="By admins" value={all.filter((e) => e.actor.type === 'admin').length} />
        <StatCard icon={ShieldCheck} label="Money changes" value={all.filter((e) => /^(wallet|complaint\.refund)/.test(e.action)).length} tone="amber" hint="Credits, debits, refunds" />
        <StatCard icon={Bot} label="System and riders" value={all.filter((e) => e.actor.type !== 'admin').length} />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Tabs
          value={actor}
          onChange={setActor}
          tabs={[{ key: 'all', label: 'Everyone' }, ...(Object.keys(ACTOR) as ActorType[]).map((k) => ({ key: k, label: ACTOR[k].label, count: all.filter((e) => e.actor.type === k).length }))]}
        />
        <Select className="w-44" value={area} onChange={(e) => setArea(e.target.value)}>
          <option value="all">All areas</option>
          {areas.map((a) => <option key={a} value={a}>{a}</option>)}
        </Select>
        <Select className="w-36" value={days} onChange={(e) => setDays(e.target.value)}>
          <option value="1">Today</option>
          <option value="7">7 days</option>
          <option value="30">30 days</option>
          <option value="90">90 days</option>
        </Select>
        <div className="relative min-w-60 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <Input className="pl-9" placeholder="Search customer, product, reason…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>

      {q.isPending ? <Spinner /> : q.isError ? <ErrorBox error={q.error} /> : rows.length === 0 ? <Card><Empty>No events match.</Empty></Card> : (
        <div className="space-y-6">
          {Object.entries(groups).map(([day, evs]) => (
            <div key={day}>
              <div className="mb-2 text-xs font-semibold tracking-[0.08em] text-slate-500 uppercase">{day === istDate() ? 'Today' : fmtDate(day)}</div>
              <Card className="divide-y divide-slate-100">
                {evs.map((e) => {
                  const A = ACTOR[e.actor.type];
                  const link = entityLink(e.entity);
                  const expanded = open === e.id;
                  return (
                    <div key={e.id}>
                      <button className="flex w-full items-start gap-4 px-5 py-3.5 text-left hover:bg-slate-50/60" onClick={() => setOpen(expanded ? null : e.id)}>
                        <span className="w-16 shrink-0 pt-2 text-xs text-slate-500">{fmtTime(e.at)}</span>
                        <IconTile icon={A.icon} size="sm" tone={A.tone === 'blue' ? 'brand' : A.tone === 'gray' ? 'slate' : A.tone} />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm text-slate-900">{e.summary}</div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span>{e.actor.name}</span>
                            <span className="text-slate-300">·</span>
                            <code className="rounded bg-slate-100 px-1.5 py-0.5">{e.action}</code>
                            <span className="text-slate-300">·</span>
                            {link ? <Link to={link} onClick={(ev) => ev.stopPropagation()} className="text-brand-700 hover:underline">{e.entity.label}</Link> : <span>{e.entity.label}</span>}
                          </div>
                        </div>
                        {e.changes?.length ? (
                          <span className="flex items-center gap-1 pt-1 text-xs text-slate-400">
                            {e.changes.length} change{e.changes.length > 1 ? 's' : ''}
                            {expanded ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                          </span>
                        ) : null}
                      </button>
                      {expanded && e.changes?.length ? (
                        <div className="bg-slate-50/60 px-5 pt-1 pb-4 pl-[136px]">
                          <table className="text-sm">
                            <tbody>
                              {e.changes.map((c) => (
                                <tr key={c.field} className="border-b border-dashed border-slate-200 last:border-0">
                                  <td className="py-1.5 pr-8 font-medium text-slate-600">{c.field}</td>
                                  <td className={"py-1.5 pr-8 font-mono text-xs text-red-600 line-through decoration-red-300"}>{show(c.from)}</td>
                                  <td className="py-1.5 font-mono text-xs text-emerald-700">{show(c.to)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </Card>
            </div>
          ))}
        </div>
      )}
      <p className="mt-6 text-xs text-slate-500">
        <Badge tone="gray">Append only</Badge> The server writes each entry in the same database transaction as the change, so a change cannot happen without its record. Entries cannot be edited or deleted from the admin.
      </p>
    </>
  );
}
