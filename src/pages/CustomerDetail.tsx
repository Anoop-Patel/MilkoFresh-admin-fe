import { useMemo, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bike, CalendarDays, CalendarRange, Camera, Check, Clock, CreditCard, ExternalLink, Flame, Lock, MapPin, MessageSquareText, MessageSquareWarning, Milk,
  Award, Banknote, Crown, Headset, History, Minus, Navigation, Package, PauseCircle, Phone, Play, PlayCircle, Plus, RefreshCw, Repeat, Share2, SkipForward, Truck, User, Wallet, X,
} from 'lucide-react';
import { auditApi, complaintsApi, customersApi, dashboardApi, productsApi } from '../api';
import type { Customer, CustomerOrder, OrderStatus, Subscription, SupportAction } from '../api/types';
import { Avatar, Badge, Button, Callout, Card, Empty, ErrorBox, Field, IconTile, Input, Modal, PageHeader, SectionTitle, Select, Spinner, Table, Tabs, Td, Textarea, cx, type Icon, type Tone } from '../components/ui';
import { errMsg, useToast } from '../components/toast';
import { WalletAdjust } from '../components/WalletAdjust';
import { fmtFrequency, rupees, uuid } from '../lib/format';
import { addDays, fmtDate, fmtDateTime, fmtTime, istDate } from '../lib/time';
import { REASON_LABEL } from './Deliveries';
import { LOW_BALANCE_DAYS, isLow } from './Customers';

const STATUS: Record<OrderStatus, { label: string; tone: Tone; icon: Icon; ring: string }> = {
  delivered: { label: 'Delivered', tone: 'green', icon: Check, ring: 'border-emerald-500 bg-emerald-500 text-white' },
  not_delivered: { label: 'Not delivered', tone: 'red', icon: X, ring: 'border-red-500 bg-red-500 text-white' },
  pending: { label: 'Out for delivery', tone: 'amber', icon: Truck, ring: 'border-amber-500 bg-amber-50 text-amber-600' },
  locked: { label: 'Locked · packing', tone: 'blue', icon: Lock, ring: 'border-brand-500 bg-brand-50 text-brand-600' },
  scheduled: { label: 'Scheduled', tone: 'gray', icon: CalendarDays, ring: 'border-slate-300 bg-white text-slate-500' },
  skipped: { label: 'Skipped', tone: 'gray', icon: SkipForward, ring: 'border-slate-300 bg-slate-100 text-slate-500' },
  paused: { label: 'Paused', tone: 'amber', icon: PauseCircle, ring: 'border-amber-300 bg-amber-50 text-amber-600' },
};

type TabKey = 'tracking' | 'subscriptions' | 'wallet' | 'complaints';

export function CustomerDetailPage() {
  const { id = '' } = useParams();
  const [tab, setTab] = useState<TabKey>('tracking');
  const [adjusting, setAdjusting] = useState(false);
  const [support, setSupport] = useState<{ type: SupportAction['type']; subscriptionId?: string } | null>(null);

  const c = useQuery({ queryKey: ['customers', id], queryFn: () => customersApi.get(id) });
  const orders = useQuery({ queryKey: ['customers', id, 'orders'], queryFn: () => customersApi.orders(id), refetchInterval: 30_000 });
  const wallet = useQuery({ queryKey: ['wallet', id], queryFn: () => customersApi.wallet(id) });
  const complaints = useQuery({ queryKey: ['complaints', 'all'], queryFn: () => complaintsApi.list() });
  const rewards = useQuery({ queryKey: ['customers', id, 'rewards'], queryFn: () => customersApi.rewards(id) });
  const activity = useQuery({ queryKey: ['audit', 'customer', id], queryFn: () => auditApi.list({ entityType: 'customer', entityId: id }) });

  if (c.isPending) return <Spinner />;
  if (c.isError) return <ErrorBox error={c.error} />;
  const cu = c.data;
  const myComplaints = (complaints.data ?? []).filter((x) => x.customerId === id);
  const active = cu.subscriptions.filter((s) => s.status === 'active');
  const status = cu.subscriptions.length === 0 ? { label: 'No plan', tone: 'gray' as const } : active.length ? { label: 'Active', tone: 'green' as const } : { label: 'Paused', tone: 'amber' as const };
  const daysCovered = cu.dailySubscriptionCost ? Math.floor(cu.walletBalance / cu.dailySubscriptionCost) : null;
  const past = (orders.data ?? []).filter((o) => o.date <= istDate());
  const delivered = past.filter((o) => o.status === 'delivered').length;
  const missed = past.filter((o) => o.status === 'not_delivered').length;
  const spent = past.filter((o) => o.charged).reduce((s, o) => s + o.amount, 0);
  const refresh = () => { c.refetch(); orders.refetch(); wallet.refetch(); };

  return (
    <>
      <PageHeader
        back
        title={cu.name}
        badge={<Badge tone={status.tone} dot>{status.label}</Badge>}
        actions={<>
          <a href={`tel:${cu.phone}`} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"><Phone className="size-4" /> Call</a>
          <Button variant="secondary" onClick={refresh} loading={c.isFetching || orders.isFetching}><RefreshCw className="size-4" /> Refresh</Button>
          <Button variant="secondary" onClick={() => setSupport({ type: active.length ? 'skip_tomorrow' : 'add_on' })} disabled={!cu.subscriptions.length && !cu.riderId}><Headset className="size-4" /> Change plan for customer</Button>
          <Button onClick={() => setAdjusting(true)}><Wallet className="size-4" /> Credit / debit</Button>
        </>}
      />

      {/* Summary card */}
      <Card className="mb-6 p-5">
        <div className="mb-5 flex flex-wrap items-center gap-4">
          <div className="grid size-14 place-items-center rounded-2xl border border-slate-200 bg-slate-50 text-lg font-semibold text-slate-600">
            {cu.name.split(' ').map((w) => w[0]).join('').slice(0, 2)}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h2 className="text-xl font-semibold text-slate-900">{cu.name}</h2>
              <Badge tone={status.tone} dot>{status.label}</Badge>
              {cu.streakDays >= 7 && <Badge tone="amber"><Flame className="size-3" /> {cu.streakDays}-day streak</Badge>}
              {cu.level && <Badge tone={cu.level === 'Gold' ? 'amber' : 'gray'}><Crown className="size-3" /> {cu.level}</Badge>}
              {cu.paymentMode === 'cod' && <Badge tone="blue"><Banknote className="size-3" /> Cash on delivery</Badge>}
            </div>
            <p className="text-sm text-slate-500">
              Customer since {fmtDate(cu.createdAt.slice(0, 10))} · ID {cu.id.toUpperCase()} · <Share2 className="inline size-3.5" /> referral code <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-700">{cu.referralCode}</code>
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <InfoTile icon={Phone} label="Phone" value={cu.phone} />
          <InfoTile icon={MapPin} label="Address" value={cu.address} />
          <InfoTile icon={MessageSquareText} label="Delivery instructions" value={cu.deliveryInstructions} />
          <InfoTile icon={Bike} label="Route" value={cu.riderName ? `${cu.riderName} · stop #${cu.routeSequence}` : 'Not assigned'} warn={!cu.riderName} />
          <InfoTile
            icon={Wallet}
            label="Wallet balance"
            value={rupees(cu.walletBalance)}
            sub={daysCovered === null ? 'No active plan' : `Covers ${daysCovered} day${daysCovered === 1 ? '' : 's'}`}
            warn={isLow(cu)}
          />
          <InfoTile icon={CreditCard} label="Daily spend" value={rupees(cu.dailySubscriptionCost)} sub="Average across the week" />
          <InfoTile icon={Flame} label="Delivery streak" value={`${cu.streakDays} days`} sub="Pauses freeze it, misses don't break it" />
          <InfoTile icon={Milk} label="Bottles to return" value={String(cu.bottlesDue)} sub="Glass bottles with the customer" />
        </div>
        {isLow(cu) && (
          <div className="mt-4 rounded-xl border border-dashed border-amber-300 bg-amber-50/60 px-4 py-3 text-sm text-amber-800">
            Wallet covers less than {LOW_BALANCE_DAYS} days. The customer has been warned in the app; tomorrow's order still goes out if the balance covers it at cutoff.
          </div>
        )}
      </Card>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        {/* Main */}
        <Card className="min-w-0 p-5">
          <div className="mb-5">
            <Tabs<TabKey>
              value={tab}
              onChange={setTab}
              tabs={[
                { key: 'tracking', label: 'Order tracking', count: orders.data?.length, icon: Truck },
                { key: 'subscriptions', label: 'Subscriptions', count: cu.subscriptions.length, icon: Repeat },
                { key: 'wallet', label: 'Wallet', count: wallet.data?.length, icon: Wallet },
                { key: 'complaints', label: 'Complaints', count: myComplaints.length, icon: MessageSquareWarning },
              ]}
            />
          </div>

          {tab === 'tracking' && (orders.isPending ? <Spinner /> : orders.isError ? <ErrorBox error={orders.error} /> : (
            <OrderTimeline orders={orders.data} subs={cu.subscriptions} />
          ))}

          {tab === 'subscriptions' && (cu.subscriptions.length === 0 ? <Empty>No subscription yet. The customer signed up but has not picked a plan.</Empty> : (
            <div className="space-y-3">
              {cu.subscriptions.map((s) => <SubscriptionCard key={s.id} s={s} onAction={(type) => setSupport({ type, subscriptionId: s.id })} />)}
            </div>
          ))}

          {tab === 'wallet' && (wallet.isPending ? <Spinner /> : wallet.isError ? <ErrorBox error={wallet.error} /> : wallet.data.length === 0 ? <Empty>No transactions yet.</Empty> : (
            <div className="-mx-5">
              <Table head={['When', 'Description', 'Amount', 'Balance']}>
                {wallet.data.map((w) => (
                  <tr key={w.id}>
                    <Td className="whitespace-nowrap text-slate-500">{fmtDateTime(w.createdAt)}</Td>
                    <Td>
                      {w.description}
                      {w.reason && <div className="text-xs text-slate-500">Reason: {w.reason}</div>}
                    </Td>
                    <Td className={cx('font-medium whitespace-nowrap', w.amount > 0 ? 'text-emerald-600' : 'text-slate-800')}>{rupees(w.amount, { sign: true })}</Td>
                    <Td className="text-slate-500">{rupees(w.balanceAfter)}</Td>
                  </tr>
                ))}
              </Table>
            </div>
          ))}

          {tab === 'complaints' && (myComplaints.length === 0 ? <Empty>No complaints from this customer.</Empty> : (
            <ul className="space-y-3">
              {myComplaints.map((x) => (
                <li key={x.id} className="flex items-start gap-3 rounded-xl border border-slate-200 p-4">
                  <IconTile icon={MessageSquareWarning} size="sm" tone={x.status === 'open' ? 'red' : 'slate'} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium capitalize">{x.type}</span>
                      <span className="text-xs text-slate-500">Delivery {fmtDate(x.deliveryDate)} · raised {fmtDateTime(x.createdAt)}</span>
                    </div>
                    <p className="mt-1 text-sm text-slate-700">{x.description}</p>
                    {x.resolutionNote && <p className="mt-1 text-xs text-slate-500">{x.refundAmount ? `Refunded ${rupees(x.refundAmount)}. ` : ''}{x.resolutionNote}</p>}
                  </div>
                  <Badge tone={x.status === 'open' ? 'red' : x.status === 'refunded' ? 'green' : 'gray'} dot>{x.status}</Badge>
                </li>
              ))}
              <Link to="/complaints" className="inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:underline">Open complaint queue <ExternalLink className="size-3.5" /></Link>
            </ul>
          ))}
        </Card>

        {/* Right rail */}
        <aside className="space-y-6">
          <Card className="overflow-hidden">
            <SectionTitle className="px-5 pt-4 pb-2" action={<button onClick={() => setTab('tracking')} className="font-medium text-slate-700 hover:underline">View all</button>}>Latest orders</SectionTitle>
            <ul>
              {(orders.data ?? []).filter((o) => o.date <= addDays(istDate(), 1)).slice(0, 5).map((o, i, arr) => {
                const st = STATUS[o.status];
                return (
                  <li key={o.orderId} className="flex items-center gap-3 px-5 py-2.5">
                    <span className="grid size-9 place-items-center rounded-lg bg-slate-100 text-xs font-semibold text-slate-600">#{arr.length - i}</span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{o.items.map((x) => x.productName).join(', ')}</div>
                      <div className="text-xs text-slate-500">{fmtDate(o.date)}</div>
                    </div>
                    <Badge tone={st.tone}>{st.label}</Badge>
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card className="p-5">
            <SectionTitle className="mb-3">This week</SectionTitle>
            <div className="grid grid-cols-3 gap-2 text-center">
              <MiniStat label="Delivered" value={delivered} tone="text-emerald-600" />
              <MiniStat label="Missed" value={missed} tone={missed ? 'text-red-600' : 'text-slate-900'} />
              <MiniStat label="Charged" value={rupees(spent)} />
            </div>
            <p className="mt-3 text-xs text-slate-500">Missed deliveries are never charged.</p>
          </Card>

          <Card className="p-5">
            <SectionTitle className="mb-3" action={<Link to="/loyalty" className="font-medium text-slate-700 hover:underline">Milestones</Link>}>Rewards earned</SectionTitle>
            {rewards.isPending ? <Spinner /> : !rewards.data?.length ? (
              <p className="text-sm text-slate-500">No milestone reached yet. First reward at a 7-day streak.</p>
            ) : (
              <ul className="space-y-2">
                {rewards.data.map((g) => (
                  <li key={g.id} className="flex items-center gap-3">
                    <IconTile icon={Award} size="sm" tone="amber" />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium">{g.badge} <span className="font-normal text-slate-500">· {g.streakDays} days</span></div>
                      <div className="text-xs text-slate-500">{g.rewardKind === 'wallet_credit' ? `${rupees(g.value)} credited` : `Free ${g.productName}`} · {fmtDate(g.grantedAt.slice(0, 10))}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-5">
            <SectionTitle className="mb-3" action={<Link to="/audit" className="font-medium text-slate-700 hover:underline">Audit log</Link>}>Changes by staff</SectionTitle>
            {activity.isPending ? <Spinner /> : !activity.data?.length ? (
              <p className="text-sm text-slate-500">No admin changes for this customer.</p>
            ) : (
              <ul className="space-y-3">
                {activity.data.slice(0, 5).map((e) => (
                  <li key={e.id} className="flex gap-3 text-sm">
                    <History className="mt-0.5 size-4 shrink-0 text-slate-400" />
                    <div className="min-w-0">
                      <div className="text-slate-800">{e.summary}</div>
                      <div className="text-xs text-slate-500">{e.actor.name} · {fmtDateTime(e.at)}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-5">
            <SectionTitle className="mb-3">Route</SectionTitle>
            {cu.riderName ? (
              <>
                <div className="flex flex-wrap gap-2">
                  <Chip><Avatar name={cu.riderName} size="sm" /> {cu.riderName}</Chip>
                  <Chip><Navigation className="size-3.5 text-slate-400" /> Stop #{cu.routeSequence}</Chip>
                </div>
                <p className="mt-3 text-sm text-slate-600">{cu.address}</p>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${cu.lat},${cu.lng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-brand-600 hover:underline"
                >
                  <MapPin className="size-4" /> Open in Google Maps
                </a>
              </>
            ) : (
              <div className="text-sm text-slate-500">
                Not on any route yet. <Link to="/riders" className="font-medium text-brand-600 hover:underline">Assign to a rider</Link>
              </div>
            )}
          </Card>
        </aside>
      </div>

      {adjusting && <WalletAdjust customer={cu} onClose={() => setAdjusting(false)} />}
      {support && <SupportActionModal customer={cu} initial={support} onClose={() => setSupport(null)} />}
    </>
  );
}

// ---------------------------------------------------------------- order timeline

function OrderTimeline({ orders, subs }: { orders: CustomerOrder[]; subs: Subscription[] }) {
  const today = istDate();
  const [showAll, setShowAll] = useState(false);
  const all = [...orders].sort((a, b) => a.date.localeCompare(b.date));
  // Recent past + today + upcoming by default; older history on demand
  const chrono = showAll ? all : all.filter((o) => o.date >= addDays(today, -2));
  const hidden = all.length - chrono.length;
  const since = subs.length ? subs.map((s) => s.startDate).sort()[0] : null;

  return (
    <ol className="relative space-y-4 before:absolute before:top-5 before:bottom-5 before:left-[17px] before:w-px before:bg-slate-200">
      {/* START */}
      <li className="relative flex gap-4">
        <span className="z-10 grid size-9 shrink-0 place-items-center rounded-full border border-slate-200 bg-white text-slate-500"><Play className="size-4" /></span>
        <div className="flex-1 rounded-2xl border border-dashed border-slate-300 bg-slate-50/50 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="text-[11px] font-semibold tracking-[0.1em] text-slate-500 uppercase">Start · how orders begin</div>
              <div className="mt-1 font-semibold text-slate-900">{since ? `Subscribed since ${fmtDate(since)}` : 'No subscription yet'}</div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {subs.map((s) => <Chip key={s.id}><Package className="size-3.5 text-slate-400" /> {s.productName} {s.unit} × {s.quantity}</Chip>)}
            </div>
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-500"><Clock className="size-4" /> Each order locks at the cutoff the night before. Changes after cutoff apply from the day after.</p>
        </div>
      </li>

      {hidden > 0 && (
        <li className="relative flex gap-4">
          <span className="z-10 grid size-9 shrink-0 place-items-center rounded-full border border-dashed border-slate-300 bg-white text-xs text-slate-400">{hidden}</span>
          <button onClick={() => setShowAll(true)} className="flex-1 rounded-2xl border border-dashed border-slate-300 px-4 py-2.5 text-left text-sm font-medium text-brand-600 hover:bg-brand-50">
            Show {hidden} earlier order{hidden === 1 ? '' : 's'}
          </button>
        </li>
      )}

      {chrono.length === 0 && <li className="pl-14 text-sm text-slate-500">No orders in the last week or the next two days.</li>}

      {chrono.map((o) => {
        const st = STATUS[o.status];
        const I = st.icon;
        const when = o.date === today ? 'Today' : o.date === addDays(today, 1) ? 'Tomorrow' : o.date === addDays(today, -1) ? 'Yesterday' : null;
        return (
          <li key={o.orderId} className="relative flex gap-4">
            <span className={cx('z-10 grid size-9 shrink-0 place-items-center rounded-full border-2 text-xs font-semibold', st.ring)}>
              <I className="size-4" />
            </span>
            <div className={cx('flex-1 rounded-2xl border bg-white p-4', when === 'Today' ? 'border-brand-500 ring-4 ring-brand-50' : 'border-slate-200')}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.1em] text-slate-500 uppercase">
                    Order {all.indexOf(o) + 1} · {fmtDate(o.date)}
                    {when && <span className="rounded-full bg-brand-600 px-2 py-0.5 text-[10px] tracking-normal text-white normal-case">{when}</span>}
                  </div>
                  <div className="mt-1 font-semibold text-slate-900">{o.items.map((x) => `${x.productName} ${x.unit} × ${x.qty}${x.addOn ? ' (add-on)' : ''}`).join(' · ')}</div>
                </div>
                <Badge tone={st.tone} dot>{st.label}</Badge>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-sm">
                {o.riderName && <Chip><User className="size-3.5 text-slate-400" /> {o.riderName}</Chip>}
                {o.markedAt && <Chip><Clock className="size-3.5 text-slate-400" /> {fmtTime(o.markedAt)}</Chip>}
                {o.reason && <Chip tone="red">{REASON_LABEL[o.reason]}</Chip>}
                {o.proof?.kind === 'gps' && (
                  <a href={`https://www.google.com/maps/search/?api=1&query=${o.proof.lat},${o.proof.lng}`} target="_blank" rel="noreferrer">
                    <Chip><MapPin className="size-3.5 text-emerald-600" /> GPS proof</Chip>
                  </a>
                )}
                {o.proof?.kind === 'photo' && (
                  <a href={o.proof.photoUrl} target="_blank" rel="noreferrer">
                    <Chip><Camera className="size-3.5 text-emerald-600" /> Photo proof</Chip>
                  </a>
                )}
                {o.note && <span className="text-xs text-slate-500">{o.note}</span>}
                <span className="ml-auto text-sm">
                  {o.amount > 0 && <span className="font-semibold text-slate-900">{rupees(o.amount)}</span>}{' '}
                  <span className={cx('text-xs', o.charged ? 'text-emerald-600' : 'text-slate-400')}>
                    {o.charged ? '· charged' : o.status === 'not_delivered' ? '· not charged' : o.amount > 0 ? '· charged on delivery' : ''}
                  </span>
                </span>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function SubscriptionCard({ s, onAction }: { s: Subscription; onAction: (t: SupportAction['type']) => void }) {
  return (
    <div className="rounded-2xl border border-slate-200 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-3">
          <IconTile icon={Milk} tone="brand" />
          <div>
            <div className="font-semibold text-slate-900">{s.productName} {s.unit} × {s.quantity}</div>
            <div className="text-sm text-slate-500">{fmtFrequency(s.frequency)}</div>
          </div>
        </div>
        <Badge tone={s.status === 'active' ? 'green' : s.status === 'paused' ? 'amber' : 'gray'} dot>{s.status}</Badge>
      </div>
      <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
        <Chip><CalendarDays className="size-3.5 text-slate-400" /> Started {fmtDate(s.startDate)}</Chip>
        {s.pause && <Chip tone="amber"><CalendarRange className="size-3.5" /> Vacation {fmtDate(s.pause.from)} – {fmtDate(s.pause.to)}</Chip>}
        {s.status !== 'cancelled' && (
          <div className="ml-auto flex flex-wrap gap-1.5">
            {s.status === 'active' && <Button size="sm" variant="secondary" onClick={() => onAction('skip_tomorrow')}><SkipForward className="size-3.5" /> Skip tomorrow</Button>}
            {s.status === 'paused' || s.pause
              ? <Button size="sm" variant="secondary" onClick={() => onAction('resume')}><PlayCircle className="size-3.5" /> Resume</Button>
              : <Button size="sm" variant="secondary" onClick={() => onAction('pause')}><PauseCircle className="size-3.5" /> Pause</Button>}
            <Button size="sm" variant="secondary" onClick={() => onAction('change_quantity')}><Repeat className="size-3.5" /> Quantity</Button>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- small pieces

function InfoTile({ icon: I, label, value, sub, warn }: { icon: Icon; label: string; value: string; sub?: string; warn?: boolean }) {
  return (
    <div className={cx('relative flex items-start gap-3 overflow-hidden rounded-xl border p-3.5', warn ? 'border-amber-200 bg-amber-50/40' : 'border-slate-200')}>
      <IconTile icon={I} size="sm" tone={warn ? 'amber' : 'slate'} />
      <div className="min-w-0">
        <div className="text-xs text-slate-500">{label}</div>
        <div className={cx('text-sm font-semibold', warn ? 'text-amber-700' : 'text-slate-900')}>{value}</div>
        {sub && <div className="text-[11px] text-slate-400">{sub}</div>}
      </div>
      <I className="pointer-events-none absolute -right-1.5 -bottom-2 size-12 text-slate-100" />
    </div>
  );
}

function Chip({ children, tone }: { children: ReactNode; tone?: 'red' | 'amber' }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium',
        tone === 'red' ? 'border-red-200 bg-red-50 text-red-700' : tone === 'amber' ? 'border-amber-200 bg-amber-50 text-amber-700' : 'border-slate-200 bg-white text-slate-700',
      )}
    >
      {children}
    </span>
  );
}

const MiniStat = ({ label, value, tone = 'text-slate-900' }: { label: string; value: ReactNode; tone?: string }) => (
  <div className="rounded-xl bg-slate-50 px-2 py-3">
    <div className={cx('text-lg font-semibold', tone)}>{value}</div>
    <div className="text-[11px] text-slate-500">{label}</div>
  </div>
);

// ---------------------------------------------------------------- support actions

const ACTIONS: { key: SupportAction['type']; label: string; icon: Icon }[] = [
  { key: 'skip_tomorrow', label: 'Skip tomorrow', icon: SkipForward },
  { key: 'pause', label: 'Pause', icon: PauseCircle },
  { key: 'resume', label: 'Resume', icon: PlayCircle },
  { key: 'change_quantity', label: 'Quantity', icon: Repeat },
  { key: 'add_on', label: 'Add-on', icon: Plus },
];

/** Support makes the same change the customer could make in the app, with the same cutoff rules, plus a reason for the audit log */
function SupportActionModal({ customer, initial, onClose }: { customer: Customer; initial: { type: SupportAction['type']; subscriptionId?: string }; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const products = useQuery({ queryKey: ['products'], queryFn: productsApi.list });
  const demand = useQuery({ queryKey: ['dashboard'], queryFn: dashboardApi.summary });
  const subs = customer.subscriptions.filter((s) => s.status !== 'cancelled');
  const [type, setType] = useState(initial.type);
  const [subId, setSubId] = useState(initial.subscriptionId ?? subs[0]?.id ?? '');
  const sub = subs.find((s) => s.id === subId);
  const afterCutoff = demand.data?.demandLocked ?? false;
  const first = addDays(istDate(), afterCutoff ? 2 : 1);
  const [from, setFrom] = useState(first);
  const [to, setTo] = useState(addDays(first, 3));
  const [qty, setQty] = useState(sub?.quantity ?? 1);
  const [productId, setProductId] = useState('');
  const [addQty, setAddQty] = useState(1);
  const [reason, setReason] = useState('');
  // One key per open dialog: a double click or retry never applies twice
  const key = useMemo(() => uuid(), []);

  const action = ((): SupportAction | null => {
    switch (type) {
      case 'skip_tomorrow': return sub ? { type, subscriptionId: sub.id } : null;
      case 'pause': return sub ? { type, subscriptionId: sub.id, from, to } : null;
      case 'resume': return sub ? { type, subscriptionId: sub.id } : null;
      case 'change_quantity': return sub ? { type, subscriptionId: sub.id, quantity: qty } : null;
      case 'add_on': return productId ? { type, productId, qty: addQty } : null;
    }
  })();

  const m = useMutation({
    mutationFn: () => customersApi.act(customer.id, { action: action!, reason: reason.trim(), idempotencyKey: key }),
    onSuccess: (r) => {
      for (const k of [['customers'], ['demand'], ['forecast'], ['audit'], ['dashboard']]) qc.invalidateQueries({ queryKey: k });
      toast(r.message);
      onClose();
    },
    onError: (e) => toast(errMsg(e), 'error'),
  });

  const needsSub = type !== 'add_on';
  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={`Change plan for ${customer.name}`}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button onClick={() => m.mutate()} loading={m.isPending} disabled={!action || !reason.trim() || (type === 'skip_tomorrow' && afterCutoff)}>Apply change</Button>
      </>}
    >
      <div className="space-y-5">
        <div className="flex flex-wrap gap-2">
          {ACTIONS.map((a) => (
            <button
              key={a.key}
              type="button"
              onClick={() => setType(a.key)}
              className={cx('inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm', type === a.key ? 'border-brand-500 bg-brand-50 font-medium text-brand-700 ring-4 ring-brand-50' : 'border-slate-200 text-slate-600 hover:bg-slate-50')}
            >
              <a.icon className="size-4" /> {a.label}
            </button>
          ))}
        </div>

        <Callout icon={Clock} tone={afterCutoff ? 'amber' : 'green'}>
          {afterCutoff
            ? <>Tomorrow's orders are <b>locked</b>. Changes apply from <b>{fmtDate(first)}</b>, the same rule the customer app follows.</>
            : <>Before cutoff: changes apply from <b>tomorrow, {fmtDate(first)}</b>.</>}
        </Callout>

        {needsSub && (
          <Field label="Subscription">
            <Select value={subId} onChange={(e) => { setSubId(e.target.value); setQty(subs.find((s) => s.id === e.target.value)?.quantity ?? 1); }}>
              {subs.length === 0 && <option value="">No subscriptions</option>}
              {subs.map((s) => <option key={s.id} value={s.id}>{s.productName} {s.unit} × {s.quantity} · {fmtFrequency(s.frequency)} · {s.status}</option>)}
            </Select>
          </Field>
        )}

        {type === 'skip_tomorrow' && afterCutoff && (
          <p className="text-sm text-red-600">Too late to skip tomorrow. Pause from {fmtDate(first)} instead, or refund the wallet after the delivery.</p>
        )}
        {type === 'pause' && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="From"><Input type="date" min={first} value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
            <Field label="To (inclusive)"><Input type="date" min={from} value={to} onChange={(e) => setTo(e.target.value)} /></Field>
          </div>
        )}
        {type === 'resume' && sub?.pause && (
          <p className="text-sm text-slate-600">Paused {fmtDate(sub.pause.from)} – {fmtDate(sub.pause.to)}. Deliveries restart on {fmtDate(first)}; days already locked stay paused.</p>
        )}
        {type === 'change_quantity' && (
          <Field label="New quantity per delivery" hint={sub ? `Now ${sub.quantity}. ${rupees((products.data?.find((p) => p.id === sub.productId)?.price ?? 0) * qty)} per delivery after the change.` : undefined}>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => setQty(Math.max(1, qty - 1))}><Minus className="size-3.5" /></Button>
              <Input type="number" min={1} max={10} className="w-20 text-center" value={qty} onChange={(e) => setQty(Number(e.target.value))} />
              <Button variant="secondary" size="sm" onClick={() => setQty(Math.min(10, qty + 1))}><Plus className="size-3.5" /></Button>
            </div>
          </Field>
        )}
        {type === 'add_on' && (
          <div className="grid grid-cols-[1fr_120px] gap-3">
            <Field label={`One-time add-on on ${fmtDate(first)}`} hint="Charged from the wallet only if delivered">
              <Select value={productId} onChange={(e) => setProductId(e.target.value)}>
                <option value="" disabled>Pick a product</option>
                {products.data?.filter((p) => p.isActive).map((p) => <option key={p.id} value={p.id}>{p.name} {p.unit} · {rupees(p.price)}</option>)}
              </Select>
            </Field>
            <Field label="Quantity"><Input type="number" min={1} max={10} value={addQty} onChange={(e) => setAddQty(Number(e.target.value))} /></Field>
          </div>
        )}

        <Field label="Reason (saved in the audit log)">
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Customer called, travelling to Pune till Sunday" />
        </Field>
      </div>
    </Modal>
  );
}
