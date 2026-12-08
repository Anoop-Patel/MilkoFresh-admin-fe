import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ChevronRight, ClipboardList, CloudOff, Lock, MessageSquareWarning, Pin, Sparkles, Truck, UserPlus, X, XCircle } from 'lucide-react';
import { customersApi, dashboardApi, deliveriesApi, financeApi, ridersApi } from '../api';
import { countdown, fmtTime, istDate } from '../lib/time';
import { IconTile, cx, type Icon, type Tone } from './ui';

const FLAG = 'mf_show_briefing';
const AUTO_CLOSE_MS = 5000;

/** Call right after a successful sign-in; the briefing shows once on the next screen. */
export const queueBriefing = () => sessionStorage.setItem(FLAG, '1');

type Item = { key: string; icon: Icon; tone: Tone; title: string; sub: string; to: string; urgent?: boolean };

export function LoginBriefing() {
  const [open, setOpen] = useState(() => sessionStorage.getItem(FLAG) === '1');
  const [pinned, setPinned] = useState(false); // user clicked inside: no auto-close
  const [hover, setHover] = useState(false); // pointer over the card: pause
  const [left, setLeft] = useState(AUTO_CLOSE_MS);
  const remaining = useRef(AUTO_CLOSE_MS);

  useEffect(() => {
    if (open) sessionStorage.removeItem(FLAG);
  }, [open]);

  const today = istDate();
  const summary = useQuery({ queryKey: ['dashboard'], queryFn: dashboardApi.summary, enabled: open });
  const routes = useQuery({ queryKey: ['deliveries', 'today'], queryFn: deliveriesApi.today, enabled: open });
  const customers = useQuery({ queryKey: ['customers', 'all'], queryFn: () => customersApi.list({ pageSize: 500 }), enabled: open });
  const payments = useQuery({ queryKey: ['payments', today, today], queryFn: () => financeApi.payments({ from: today, to: today }), enabled: open });
  const syncs = useQuery({ queryKey: ['sync-events', today], queryFn: () => ridersApi.syncEvents({ date: today }), enabled: open });
  const ready = summary.isSuccess && routes.isSuccess && customers.isSuccess;

  // Countdown starts once the content is on screen; pauses on hover; stops when pinned.
  // Uses a wall-clock deadline (not animation frames) so a background tab still closes on time.
  useEffect(() => {
    if (!open || !ready || pinned || hover) return;
    const deadline = Date.now() + remaining.current;
    const t = setInterval(() => {
      remaining.current = Math.max(0, deadline - Date.now());
      setLeft(remaining.current);
    }, 100);
    return () => clearInterval(t);
  }, [open, ready, pinned, hover]);

  useEffect(() => {
    if (left === 0) setOpen(false);
  }, [left]);

  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open]);

  if (!open) return null;

  const d = summary.data;
  const items: Item[] = [];
  if (d) {
    items.push(
      d.demandLocked
        ? { key: 'demand', icon: Lock, tone: 'gray', title: `Tomorrow's demand is locked`, sub: `${d.tomorrowOrders} orders. Send the packing sheet to the dairy.`, to: '/demand' }
        : { key: 'demand', icon: ClipboardList, tone: 'blue', title: `Orders lock at ${fmtTime(d.cutoffAt)}`, sub: `${countdown(d.cutoffAt)} left · ${d.tomorrowOrders} orders so far`, to: '/demand' },
    );
    if (d.openComplaints) items.push({ key: 'complaints', icon: MessageSquareWarning, tone: 'red', title: `${d.openComplaints} open complaint${d.openComplaints > 1 ? 's' : ''}`, sub: 'Spoilt, leaked or missed deliveries waiting for a reply', to: '/complaints', urgent: true });
    if (d.lowBalanceCustomers) items.push({ key: 'balance', icon: AlertTriangle, tone: 'amber', title: `${d.lowBalanceCustomers} wallet${d.lowBalanceCustomers > 1 ? 's' : ''} under 2 days`, sub: 'Remind them to recharge before tonight’s cutoff', to: '/customers?lowBalance=1', urgent: true });
  }
  const failedStops = routes.data?.routes.reduce((s, r) => s + r.notDelivered, 0) ?? 0;
  if (failedStops) items.push({ key: 'failed', icon: Truck, tone: 'red', title: `${failedStops} stop${failedStops > 1 ? 's' : ''} not delivered today`, sub: 'Not charged. Check reasons and call the customer.', to: '/deliveries' });
  const unassigned = customers.data?.items.filter((c) => !c.riderId).length ?? 0;
  if (unassigned) items.push({ key: 'unassigned', icon: UserPlus, tone: 'blue', title: `${unassigned} customer${unassigned > 1 ? 's' : ''} without a route`, sub: 'They will not get deliveries until assigned', to: '/riders' });
  const failedPays = payments.data?.filter((p) => p.status === 'failed').length ?? 0;
  if (failedPays) items.push({ key: 'pay', icon: XCircle, tone: 'amber', title: `${failedPays} failed recharge${failedPays > 1 ? 's' : ''} today`, sub: 'Customer may need help paying', to: '/finance' });

  const rejected = syncs.data?.filter((e) => e.decision === 'rejected_late' || e.decision === 'rejected_conflict').length ?? 0;
  if (rejected) items.push({ key: 'sync', icon: CloudOff, tone: 'amber', title: `${rejected} rider update${rejected > 1 ? 's' : ''} rejected`, sub: 'Synced after the lockout grace. Check with the rider and customer.', to: '/rider-performance?tab=sync' });
  const urgent = items.filter((i) => i.urgent).length;
  const close = () => setOpen(false);

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center bg-slate-900/25 p-4 pt-[10vh] backdrop-blur-[2px]" onMouseDown={close}>
      <div
        role="dialog"
        aria-labelledby="briefing-title"
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onMouseDown={(e) => {
          e.stopPropagation();
          setPinned(true);
        }}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
      >
        {/* Countdown bar */}
        <div className="h-1 bg-slate-100">
          <div className={cx('h-full bg-brand-500', pinned && 'bg-slate-300')} style={{ width: `${(left / AUTO_CLOSE_MS) * 100}%` }} />
        </div>

        <div className="flex items-start gap-3 border-b border-slate-100 px-6 py-5">
          <IconTile icon={Sparkles} tone="brand" />
          <div className="flex-1">
            <h2 id="briefing-title" className="font-semibold text-slate-900">Today's priorities</h2>
            <p className="text-sm text-slate-500">
              {ready ? (urgent ? `${urgent} need${urgent === 1 ? 's' : ''} attention now.` : 'All calm. Here is the plan for today.') : 'Checking operations…'}
            </p>
          </div>
          <button onClick={close} className="grid size-8 place-items-center rounded-full text-slate-400 hover:bg-slate-100" aria-label="Close">
            <X className="size-4" />
          </button>
        </div>

        <ul className="max-h-[50vh] divide-y divide-slate-100 overflow-y-auto">
          {!ready && <li className="px-6 py-8 text-center text-sm text-slate-500">Loading…</li>}
          {ready && items.map((i) => (
            <li key={i.key}>
              <Link to={i.to} onClick={close} className="flex items-center gap-3 px-6 py-3.5 hover:bg-slate-50">
                <IconTile icon={i.icon} size="sm" tone={i.tone === 'blue' ? 'brand' : i.tone === 'gray' ? 'slate' : i.tone} />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-slate-900">{i.title}</div>
                  <div className="truncate text-xs text-slate-500">{i.sub}</div>
                </div>
                <ChevronRight className="size-4 text-slate-300" />
              </Link>
            </li>
          ))}
        </ul>

        <div className="flex items-center justify-between gap-3 bg-slate-50/70 px-6 py-3 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            {pinned ? <><Pin className="size-3.5" /> Kept open</> : hover ? 'Paused while you read' : `Closes in ${Math.ceil(left / 1000)}s · click to keep open`}
          </span>
          <button onClick={close} className="rounded-full bg-brand-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-700">Got it</button>
        </div>
      </div>
    </div>
  );
}
