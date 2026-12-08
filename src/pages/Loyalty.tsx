import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, Crown, Flame, Gift, Pencil, Plus, Share2, Sparkles, Ticket, Trash2, Users } from 'lucide-react';
import { loyaltyApi, productsApi } from '../api';
import type { GrowthSettings, Milestone, MilestoneInput, ReferralStatus } from '../api/types';
import { Badge, Button, Callout, Card, Empty, ErrorBox, Field, IconTile, Input, Modal, PageHeader, Panel, Segmented, Select, Spinner, StatCard, Table, Tabs, Td, Toggle, cx } from '../components/ui';
import { errMsg, useToast } from '../components/toast';
import { pct, rupees, toPaise } from '../lib/format';
import { addDays, fmtDateTime, istDate } from '../lib/time';

type Tab = 'milestones' | 'referrals' | 'levels' | 'scratch';

export function LoyaltyPage() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'milestones';
  return (
    <>
      <PageHeader title="Rewards & growth" subtitle="Streak milestones, referrals, loyalty levels and scratch cards. Customers see these in the app; the server grants them." />
      <div className="mb-6">
        <Tabs<Tab>
          value={tab}
          onChange={(t) => setParams(t === 'milestones' ? {} : { tab: t }, { replace: true })}
          tabs={[
            { key: 'milestones', label: 'Streak milestones', icon: Flame },
            { key: 'referrals', label: 'Referrals', icon: Share2 },
            { key: 'levels', label: 'Silver & Gold', icon: Crown },
            { key: 'scratch', label: 'Scratch cards', icon: Ticket },
          ]}
        />
      </div>
      {tab === 'milestones' && <Milestones />}
      {tab !== 'milestones' && <Growth tab={tab} />}
    </>
  );
}

// ---------- Milestones ----------
function Milestones() {
  const ms = useQuery({ queryKey: ['milestones'], queryFn: loyaltyApi.milestones });
  const from = addDays(istDate(), -29);
  const grants = useQuery({ queryKey: ['rewards', from], queryFn: () => loyaltyApi.rewards({ from }) });
  const [edit, setEdit] = useState<Milestone | 'new' | null>(null);
  const products = useQuery({ queryKey: ['products'], queryFn: productsApi.list });
  const pname = (id?: string) => { const p = products.data?.find((x) => x.id === id); return p ? `${p.name} ${p.unit}` : 'add-on'; };
  if (ms.isPending) return <Spinner />;
  if (ms.isError) return <ErrorBox error={ms.error} />;
  const g = grants.data ?? [];

  return (
    <>
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard icon={Award} label="Rewards granted (30 days)" value={g.length} />
        <StatCard icon={Gift} label="Value given" value={rupees(g.reduce((s, x) => s + x.value, 0))} hint="Wallet credits + free add-ons at list price" />
        <StatCard icon={Users} label="Customers rewarded" value={new Set(g.map((x) => x.customerId)).size} />
      </div>

      <div className="mb-3 flex items-center justify-between">
        <Callout icon={Flame} tone="slate">
          A streak counts <b>consecutive days with a successful delivery</b>. Skips and pauses planned before the cutoff do not break it; a missed delivery caused by us does not either. Each milestone is granted once per customer.
        </Callout>
      </div>
      <div className="mb-6 flex justify-end">
        <Button onClick={() => setEdit('new')}><Plus className="size-4" /> Add milestone</Button>
      </div>

      <div className="mb-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {ms.data.map((m) => (
          <Card key={m.id} className={cx('p-5', !m.isActive && 'opacity-60')}>
            <div className="flex items-start gap-3">
              <IconTile icon={m.rewardKind === 'wallet_credit' ? Award : Gift} tone={m.isActive ? 'amber' : 'slate'} />
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-slate-900">{m.badge}</div>
                <div className="text-sm text-slate-500">{m.streakDays}-day streak</div>
              </div>
              <button className="grid size-8 place-items-center rounded-full text-slate-400 hover:bg-slate-100" aria-label="Edit" onClick={() => setEdit(m)}><Pencil className="size-4" /></button>
            </div>
            <div className="mt-4 flex items-center justify-between">
              <span className="text-sm font-medium text-slate-800">
                {m.rewardKind === 'wallet_credit' ? `${rupees(m.rewardAmount)} wallet credit` : `Free ${pname(m.rewardProductId)} × ${m.rewardQty}`}
              </span>
              {m.isActive ? <Badge tone="green" dot>Active</Badge> : <Badge tone="gray" dot>Off</Badge>}
            </div>
          </Card>
        ))}
      </div>

      <Panel title="Rewards granted · last 30 days">
        {grants.isPending ? <Spinner /> : g.length === 0 ? <Empty>No rewards in this period.</Empty> : (
          <Table head={['When', 'Customer', 'Milestone', 'Reward', 'Value']}>
            {g.map((x) => (
              <tr key={x.id}>
                <Td className="text-slate-600">{fmtDateTime(x.grantedAt)}</Td>
                <Td><Link to={`/customers/${x.customerId}`} className="font-medium hover:text-brand-700 hover:underline">{x.customerName}</Link></Td>
                <Td><Badge tone="amber"><Flame className="size-3" /> {x.badge} · {x.streakDays} days</Badge></Td>
                <Td>{x.rewardKind === 'wallet_credit' ? 'Wallet credit' : `Free ${x.productName}`}</Td>
                <Td className="font-medium">{rupees(x.value)}</Td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
      {edit && <MilestoneModal milestone={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function MilestoneModal({ milestone, onClose }: { milestone: Milestone | null; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const products = useQuery({ queryKey: ['products'], queryFn: productsApi.list });
  const [f, setF] = useState<MilestoneInput>(
    milestone ?? { streakDays: 14, badge: '', rewardKind: 'wallet_credit', rewardAmount: 3000, isActive: true },
  );
  const m = useMutation({
    mutationFn: () => {
      const body: MilestoneInput = f.rewardKind === 'wallet_credit'
        ? { ...f, rewardProductId: undefined, rewardQty: undefined }
        : { ...f, rewardAmount: 0, rewardQty: f.rewardQty ?? 1, rewardProductId: f.rewardProductId ?? products.data?.find((p) => p.isActive && p.category !== 'milk')?.id };
      return milestone ? loyaltyApi.updateMilestone(milestone.id, body) : loyaltyApi.createMilestone(body);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['milestones'] });
      qc.invalidateQueries({ queryKey: ['audit'] });
      toast(milestone ? 'Milestone updated' : 'Milestone added');
      onClose();
    },
    onError: (e) => toast(errMsg(e), 'error'),
  });
  return (
    <Modal
      open
      onClose={onClose}
      title={milestone ? `Edit “${milestone.badge}”` : 'New streak milestone'}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => m.mutate()} loading={m.isPending}>Save</Button></>}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Badge name"><Input value={f.badge} onChange={(e) => setF({ ...f, badge: e.target.value })} placeholder="e.g. Fortnight fan" /></Field>
          <Field label="Streak length (days)"><Input type="number" min={2} value={f.streakDays} onChange={(e) => setF({ ...f, streakDays: Number(e.target.value) })} /></Field>
        </div>
        <Field label="Reward">
          <Segmented
            value={f.rewardKind}
            onChange={(k) => setF({ ...f, rewardKind: k })}
            options={[{ key: 'wallet_credit', label: 'Wallet credit' }, { key: 'free_addon', label: 'Free add-on' }]}
          />
        </Field>
        {f.rewardKind === 'wallet_credit' ? (
          <Field label="Credit amount (₹)" hint="Credited once, with a wallet entry the customer can see">
            <Input type="number" min={1} value={f.rewardAmount / 100} onChange={(e) => setF({ ...f, rewardAmount: toPaise(Number(e.target.value)) })} />
          </Field>
        ) : (
          <div className="grid grid-cols-[1fr_120px] gap-3">
            <Field label="Product" hint="Added free to the next delivery that is still open">
              <Select value={f.rewardProductId ?? ''} onChange={(e) => setF({ ...f, rewardProductId: e.target.value })}>
                <option value="" disabled>Pick a product</option>
                {products.data?.filter((p) => p.isActive).map((p) => <option key={p.id} value={p.id}>{p.name} {p.unit} · {rupees(p.price)}</option>)}
              </Select>
            </Field>
            <Field label="Quantity"><Input type="number" min={1} value={f.rewardQty ?? 1} onChange={(e) => setF({ ...f, rewardQty: Number(e.target.value) })} /></Field>
          </div>
        )}
        <Toggle checked={f.isActive} onChange={(v) => setF({ ...f, isActive: v })} label="Active" />
      </div>
    </Modal>
  );
}

// ---------- Growth: referrals, levels, scratch cards ----------
const REF_TONE: Record<ReferralStatus, 'amber' | 'green' | 'red'> = { pending: 'amber', credited: 'green', blocked: 'red' };

function Growth({ tab }: { tab: Exclude<Tab, 'milestones'> }) {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ['growth'], queryFn: loyaltyApi.growthSettings });
  const [f, setF] = useState<GrowthSettings | null>(null);
  useEffect(() => { if (q.data) setF(structuredClone(q.data)); }, [q.data]);
  const save = useMutation({
    mutationFn: () => loyaltyApi.updateGrowthSettings(f!),
    onSuccess: (g) => {
      qc.setQueryData(['growth'], g);
      qc.invalidateQueries({ queryKey: ['audit'] });
      qc.invalidateQueries({ queryKey: ['scratch-cards'] });
      toast('Saved');
    },
    onError: (e) => toast(errMsg(e), 'error'),
  });
  if (q.isPending || !f) return <Spinner />;
  if (q.isError) return <ErrorBox error={q.error} />;
  const dirty = JSON.stringify(f) !== JSON.stringify(q.data);
  const saveBar = (
    <div className="flex items-center justify-end gap-2">
      {dirty && <Badge tone="amber" dot>Unsaved changes</Badge>}
      <Button variant="secondary" disabled={!dirty} onClick={() => setF(structuredClone(q.data))}>Reset</Button>
      <Button disabled={!dirty} loading={save.isPending} onClick={() => save.mutate()}>Save</Button>
    </div>
  );

  if (tab === 'referrals') {
    const r = f.referral;
    const set = (p: Partial<typeof r>) => setF({ ...f, referral: { ...r, ...p } });
    return (
      <>
        <Card className="mb-6 p-5">
          <div className="mb-5 flex flex-wrap items-center gap-4">
            <IconTile icon={Share2} tone="brand" />
            <div className="min-w-60 flex-1">
              <div className="font-medium text-slate-900">Refer a friend</div>
              <div className="text-sm text-slate-500">Every customer gets a code. Both sides are credited after the friend's <b>first paid delivery</b>, not at sign-up, so fake accounts earn nothing.</div>
            </div>
            <Toggle checked={r.enabled} onChange={(v) => set({ enabled: v })} label={r.enabled ? 'On' : 'Off'} />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Referrer gets (₹)"><Input type="number" min={0} value={r.referrerCredit / 100} onChange={(e) => set({ referrerCredit: toPaise(Number(e.target.value)) })} /></Field>
            <Field label="New customer gets (₹)"><Input type="number" min={0} value={r.refereeCredit / 100} onChange={(e) => set({ refereeCredit: toPaise(Number(e.target.value)) })} /></Field>
            <Field label="Max referrals per customer"><Input type="number" min={1} value={r.maxPerReferrer} onChange={(e) => set({ maxPerReferrer: Number(e.target.value) })} /></Field>
          </div>
          <div className="mt-5">{saveBar}</div>
        </Card>
        <Referrals />
      </>
    );
  }

  if (tab === 'levels') {
    const setLevel = (i: number, p: Partial<GrowthSettings['levels'][number]>) => setF({ ...f, levels: f.levels.map((l, j) => (j === i ? { ...l, ...p } : l)) });
    return (
      <>
        <div className="mb-6">
          <Callout icon={Crown} tone="amber">
            Levels reward loyal households. A customer holds the highest level whose tenure <b>and</b> streak rules they meet; the server re-checks every night. Cashback is added as wallet credit on each recharge.
          </Callout>
        </div>
        <div className="mb-6 grid gap-4 lg:grid-cols-2">
          {f.levels.map((l, i) => (
            <Card key={l.id} className="relative overflow-hidden p-5">
              <div className="mb-4 flex items-center gap-3">
                <span className={cx('grid size-10 place-items-center rounded-xl', i === 0 ? 'bg-slate-100 text-slate-500' : 'bg-amber-100 text-amber-600')}><Crown className="size-5" /></span>
                <Input className="max-w-48 font-semibold" value={l.name} onChange={(e) => setLevel(i, { name: e.target.value })} />
                <div className="flex-1" />
                <button className="grid size-8 place-items-center rounded-full text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label="Remove level" onClick={() => setF({ ...f, levels: f.levels.filter((_, j) => j !== i) })}><Trash2 className="size-4" /></button>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <Field label="Days as customer"><Input type="number" min={0} value={l.minTenureDays} onChange={(e) => setLevel(i, { minTenureDays: Number(e.target.value) })} /></Field>
                <Field label="Min streak"><Input type="number" min={0} value={l.minStreakDays} onChange={(e) => setLevel(i, { minStreakDays: Number(e.target.value) })} /></Field>
                <Field label="Cashback %"><Input type="number" min={0} max={10} step={0.5} value={l.cashbackPct} onChange={(e) => setLevel(i, { cashbackPct: Number(e.target.value) })} /></Field>
              </div>
              <div className="mt-3"><Field label="Perks shown in the app"><Input value={l.perks} onChange={(e) => setLevel(i, { perks: e.target.value })} /></Field></div>
            </Card>
          ))}
        </div>
        <div className="flex items-center justify-between">
          <Button variant="secondary" onClick={() => setF({ ...f, levels: [...f.levels, { id: `l${Date.now()}`, name: 'Platinum', minTenureDays: 180, minStreakDays: 60, cashbackPct: 3, perks: '' }] })}>
            <Plus className="size-4" /> Add level
          </Button>
          {saveBar}
        </div>
      </>
    );
  }

  // scratch cards
  const sc = f.scratchCard;
  const setSc = (p: Partial<typeof sc>) => setF({ ...f, scratchCard: { ...sc, ...p } });
  const totalW = sc.prizes.reduce((s, p) => s + p.weight, 0) || 1;
  const expected = sc.prizes.reduce((s, p) => s + (p.amount * p.weight) / totalW, 0);
  return (
    <>
      <div className="mb-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card className="p-5">
          <div className="mb-5 flex flex-wrap items-center gap-4">
            <IconTile icon={Ticket} tone="brand" />
            <div className="min-w-60 flex-1">
              <div className="font-medium text-slate-900">Scratch card on recharge</div>
              <div className="text-sm text-slate-500">The prize is drawn on the server when the payment is verified; the app only reveals it.</div>
            </div>
            <Toggle checked={sc.enabled} onChange={(v) => setSc({ enabled: v })} label={sc.enabled ? 'On' : 'Off'} />
          </div>
          <div className="mb-5 grid gap-4 sm:grid-cols-2">
            <Field label="Minimum recharge (₹)"><Input type="number" min={0} value={sc.minRecharge / 100} onChange={(e) => setSc({ minRecharge: toPaise(Number(e.target.value)) })} /></Field>
            <Field label="Monthly budget (₹)" hint="Cards become “better luck” once spent"><Input type="number" min={0} value={sc.monthlyBudget / 100} onChange={(e) => setSc({ monthlyBudget: toPaise(Number(e.target.value)) })} /></Field>
          </div>
          <Table head={['Prize', 'Amount (₹)', 'Weight', 'Chance', '']}>
            {sc.prizes.map((p, i) => {
              const upd = (x: Partial<typeof p>) => setSc({ prizes: sc.prizes.map((y, j) => (j === i ? { ...y, ...x } : y)) });
              return (
                <tr key={i}>
                  <Td><Input value={p.label} onChange={(e) => upd({ label: e.target.value })} /></Td>
                  <Td><Input type="number" min={0} className="w-28" value={p.amount / 100} onChange={(e) => upd({ amount: toPaise(Number(e.target.value)) })} /></Td>
                  <Td><Input type="number" min={1} className="w-24" value={p.weight} onChange={(e) => upd({ weight: Number(e.target.value) })} /></Td>
                  <Td className="text-slate-600">{pct(p.weight / totalW)}</Td>
                  <Td><button className="grid size-8 place-items-center rounded-full text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label="Remove" onClick={() => setSc({ prizes: sc.prizes.filter((_, j) => j !== i) })}><Trash2 className="size-4" /></button></Td>
                </tr>
              );
            })}
          </Table>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <Button variant="secondary" size="sm" onClick={() => setSc({ prizes: [...sc.prizes, { label: '₹50 cashback', amount: 5000, weight: 5 }] })}><Plus className="size-3.5" /> Add prize</Button>
            {saveBar}
          </div>
        </Card>
        <Card className="h-fit p-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-medium text-slate-700"><Sparkles className="size-4 text-amber-500" /> Cost per card</div>
          <div className="text-3xl font-semibold text-slate-900">{rupees(Math.round(expected))}</div>
          <p className="mt-1 text-sm text-slate-500">Expected payout per scratch card with these weights. About {Math.floor(sc.monthlyBudget / Math.max(1, expected))} cards fit in the monthly budget.</p>
        </Card>
      </div>
      <ScratchCards />
    </>
  );
}

function Referrals() {
  const [status, setStatus] = useState<ReferralStatus | 'all'>('all');
  const q = useQuery({ queryKey: ['referrals'], queryFn: () => loyaltyApi.referrals() });
  if (q.isPending) return <Spinner />;
  if (q.isError) return <ErrorBox error={q.error} />;
  const rows = q.data.filter((r) => status === 'all' || r.status === status);
  const n = (s: ReferralStatus) => q.data.filter((r) => r.status === s).length;
  return (
    <Panel
      title="Referrals"
      action={<Tabs value={status} onChange={setStatus} tabs={[{ key: 'all', label: 'All', count: q.data.length }, { key: 'pending', label: 'Pending', count: n('pending') }, { key: 'credited', label: 'Credited', count: n('credited') }, { key: 'blocked', label: 'Blocked', count: n('blocked') }]} />}
    >
      {rows.length === 0 ? <Empty>No referrals.</Empty> : (
        <Table head={['Date', 'Referred by', 'Code', 'New customer', 'Status']}>
          {rows.map((r) => (
            <tr key={r.id}>
              <Td className="text-slate-600">{fmtDateTime(r.createdAt)}</Td>
              <Td><Link to={`/customers/${r.referrerId}`} className="font-medium hover:text-brand-700 hover:underline">{r.referrerName}</Link></Td>
              <Td><code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">{r.code}</code></Td>
              <Td><Link to={`/customers/${r.refereeId}`} className="hover:text-brand-700 hover:underline">{r.refereeName}</Link></Td>
              <Td>
                <Badge tone={REF_TONE[r.status]} dot>{r.status}</Badge>
                <div className="mt-1 text-xs text-slate-500">
                  {r.status === 'pending' ? 'Waiting for first paid delivery' : r.status === 'credited' ? `Credited ${fmtDateTime(r.creditedAt!)}` : r.blockReason}
                </div>
              </Td>
            </tr>
          ))}
        </Table>
      )}
    </Panel>
  );
}

function ScratchCards() {
  const q = useQuery({ queryKey: ['scratch-cards'], queryFn: loyaltyApi.scratchCards });
  if (q.isPending) return <Spinner />;
  if (q.isError) return <ErrorBox error={q.error} />;
  const won = q.data.reduce((s, c) => s + c.amount, 0);
  return (
    <Panel title={`Cards issued · last 30 days · ${q.data.length} cards · ${rupees(won)} won`}>
      {q.data.length === 0 ? <Empty>No cards yet.</Empty> : (
        <Table head={['Issued', 'Customer', 'Prize', 'Amount', 'Scratched']}>
          {q.data.slice(0, 50).map((c) => (
            <tr key={c.id}>
              <Td className="text-slate-600">{fmtDateTime(c.createdAt)}</Td>
              <Td><Link to={`/customers/${c.customerId}`} className="font-medium hover:text-brand-700 hover:underline">{c.customerName}</Link></Td>
              <Td>{c.prize}</Td>
              <Td className="font-medium">{c.amount ? rupees(c.amount) : '—'}</Td>
              <Td>{c.scratched ? <Badge tone="green" dot>Yes</Badge> : <Badge tone="gray" dot>Not yet</Badge>}</Td>
            </tr>
          ))}
        </Table>
      )}
    </Panel>
  );
}
