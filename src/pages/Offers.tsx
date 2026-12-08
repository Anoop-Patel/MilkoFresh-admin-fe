import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Gift, IndianRupee, Pencil, Percent, Plus, Sparkles, Tag, Users } from 'lucide-react';
import { offersApi } from '../api';
import type { Offer, OfferEligibility, OfferInput, OfferType } from '../api/types';
import { Badge, Button, ErrorBox, Field, IconTile, Input, Modal, PageHeader, Panel, Select, Spinner, StatCard, Table, Td, Textarea, Toggle, type Icon } from '../components/ui';

const TYPE_ICON: Record<OfferType, Icon> = { trial_price: Sparkles, recharge_bonus: Gift, percent_off_recharge: Percent, free_days: Tag };
import { useToast } from '../components/toast';
import { rupees, toPaise } from '../lib/format';
import { addDays, fmtDate, istDate } from '../lib/time';

export const OFFER_TYPE_LABEL: Record<OfferType, string> = {
  trial_price: 'Trial price for new subscribers',
  recharge_bonus: 'Flat bonus on recharge',
  percent_off_recharge: '% extra credit on recharge',
  free_days: 'Free days on a prepaid plan',
};
const ELIGIBILITY_LABEL: Record<OfferEligibility, string> = {
  new_customers: 'New customers only',
  existing_customers: 'Existing customers only',
  all_customers: 'All customers',
};

export function describeValue(o: Pick<Offer, 'type' | 'value' | 'minRecharge' | 'trialDays' | 'maxDiscount'>) {
  switch (o.type) {
    case 'trial_price': return `${rupees(o.value)}/day for ${o.trialDays} days`;
    case 'recharge_bonus': return `${rupees(o.value)} on ${rupees(o.minRecharge ?? 0)}+`;
    case 'percent_off_recharge': return `${o.value}% up to ${rupees(o.maxDiscount ?? 0)}, on ${rupees(o.minRecharge ?? 0)}+`;
    case 'free_days': return `${o.value} free days`;
  }
}

function offerState(o: Offer, today: string): { label: string; tone: 'green' | 'amber' | 'gray' | 'red' } {
  if (!o.isActive) return { label: 'Switched off', tone: 'red' };
  if (today < o.startDate) return { label: 'Scheduled', tone: 'amber' };
  if (today > o.endDate) return { label: 'Ended', tone: 'gray' };
  return { label: 'Live', tone: 'green' };
}

export function OffersPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const offers = useQuery({ queryKey: ['offers'], queryFn: offersApi.list });
  const stats = useQuery({ queryKey: ['offers', 'stats'], queryFn: offersApi.stats });
  const [editing, setEditing] = useState<Offer | 'new' | null>(null);
  const today = istDate();
  const toggle = useMutation({
    mutationFn: (o: Offer) => offersApi.update(o.id, { isActive: !o.isActive }),
    onSuccess: (o) => {
      qc.invalidateQueries({ queryKey: ['offers'] });
      toast(`${o.code} switched ${o.isActive ? 'on' : 'off'}`);
    },
  });

  const statFor = (id: string) => stats.data?.find((s) => s.offerId === id);
  const totalDiscount = stats.data?.reduce((s, x) => s + x.totalDiscount, 0) ?? 0;
  const totalCustomers = stats.data?.reduce((s, x) => s + x.customersUsed, 0) ?? 0;

  return (
    <>
      <PageHeader
        title="Offers"
        subtitle="Offers are applied and checked on the server; the app only displays them."
        actions={<Button onClick={() => setEditing('new')}><Plus className="size-4" /> New offer</Button>}
      />
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard icon={Tag} label="Live offers" value={offers.data?.filter((o) => offerState(o, today).label === 'Live').length ?? '—'} hint={`${offers.data?.length ?? 0} in total`} />
        <StatCard icon={Users} label="Customers who used an offer" value={totalCustomers} hint="Counted once per offer" />
        <StatCard icon={IndianRupee} label="Total discount given" value={rupees(totalDiscount)} />
      </div>
      <Panel title="All offers">
        {offers.isPending ? <Spinner /> : offers.isError ? <ErrorBox error={offers.error} /> : (
          <Table head={['Offer', 'Value', 'Who', 'Dates', 'Limit', 'Used by', 'Discount', 'Status', '']}>
            {offers.data.map((o) => {
              const s = statFor(o.id);
              const st = offerState(o, today);
              return (
                <tr key={o.id}>
                  <Td>
                    <div className="flex items-center gap-3">
                      <IconTile icon={TYPE_ICON[o.type]} size="sm" tone="brand" />
                      <div>
                        <div className="font-medium text-slate-900">{o.title}</div>
                        <div className="text-xs text-slate-500"><span className="rounded border border-slate-200 bg-slate-50 px-1 font-mono">{o.code}</span> · {OFFER_TYPE_LABEL[o.type]}</div>
                      </div>
                    </div>
                  </Td>
                  <Td className="text-sm">{describeValue(o)}</Td>
                  <Td className="text-sm">{ELIGIBILITY_LABEL[o.eligibility]}</Td>
                  <Td className="text-sm whitespace-nowrap">{fmtDate(o.startDate)} – {fmtDate(o.endDate)}</Td>
                  <Td className="text-sm">{o.usageLimitPerCustomer}× per customer</Td>
                  <Td>{s?.customersUsed ?? 0}</Td>
                  <Td className="font-medium">{rupees(s?.totalDiscount ?? 0)}</Td>
                  <Td>
                    <div className="flex items-center gap-3">
                      <Badge tone={st.tone} dot>{st.label}</Badge>
                      <Toggle checked={o.isActive} onChange={() => toggle.mutate(o)} />
                    </div>
                  </Td>
                  <Td><Button variant="ghost" size="sm" onClick={() => setEditing(o)}><Pencil className="size-3.5" /></Button></Td>
                </tr>
              );
            })}
          </Table>
        )}
      </Panel>
      {editing && <OfferForm offer={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

/** Form keeps money fields in rupees as text; converted to paise on save */
function OfferForm({ offer, onClose }: { offer: Offer | null; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const today = istDate();
  const [f, setF] = useState({
    code: offer?.code ?? '',
    title: offer?.title ?? '',
    description: offer?.description ?? '',
    type: offer?.type ?? ('recharge_bonus' as OfferType),
    value: offer ? String(offer.type === 'percent_off_recharge' || offer.type === 'free_days' ? offer.value : offer.value / 100) : '',
    minRecharge: offer?.minRecharge ? String(offer.minRecharge / 100) : '',
    maxDiscount: offer?.maxDiscount ? String(offer.maxDiscount / 100) : '',
    trialDays: String(offer?.trialDays ?? 7),
    eligibility: offer?.eligibility ?? ('all_customers' as OfferEligibility),
    startDate: offer?.startDate ?? today,
    endDate: offer?.endDate ?? addDays(today, 30),
    usageLimitPerCustomer: String(offer?.usageLimitPerCustomer ?? 1),
    isActive: offer?.isActive ?? true,
  });
  const set = (k: keyof typeof f, v: string | boolean) => setF((x) => ({ ...x, [k]: v }));
  const isRecharge = f.type === 'recharge_bonus' || f.type === 'percent_off_recharge';

  const body = (): OfferInput => ({
    code: f.code.trim().toUpperCase(),
    title: f.title.trim(),
    description: f.description.trim(),
    type: f.type,
    value: f.type === 'percent_off_recharge' || f.type === 'free_days' ? Number(f.value) : toPaise(Number(f.value)),
    minRecharge: isRecharge ? toPaise(Number(f.minRecharge || 0)) : undefined,
    maxDiscount: f.type === 'percent_off_recharge' ? toPaise(Number(f.maxDiscount || 0)) : undefined,
    trialDays: f.type === 'trial_price' ? Number(f.trialDays) : undefined,
    eligibility: f.eligibility,
    startDate: f.startDate,
    endDate: f.endDate,
    usageLimitPerCustomer: Number(f.usageLimitPerCustomer),
    isActive: f.isActive,
  });

  const errors: string[] = [];
  if (!/^[A-Z0-9]{3,15}$/i.test(f.code.trim())) errors.push('Code: 3 to 15 letters or digits');
  if (!f.title.trim()) errors.push('Title is required');
  if (!(Number(f.value) > 0)) errors.push('Value must be above 0');
  if (f.type === 'percent_off_recharge' && Number(f.value) > 100) errors.push('Percent cannot exceed 100');
  if (f.endDate < f.startDate) errors.push('End date is before start date');
  if (!(Number(f.usageLimitPerCustomer) >= 1)) errors.push('Usage limit must be at least 1');

  const m = useMutation({
    mutationFn: () => (offer ? offersApi.update(offer.id, body()) : offersApi.create(body())),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['offers'] });
      toast(offer ? 'Offer updated' : 'Offer created');
      onClose();
    },
  });

  const valueLabel = {
    trial_price: 'Price per day during trial (₹)',
    recharge_bonus: 'Bonus credited (₹)',
    percent_off_recharge: 'Extra credit (%)',
    free_days: 'Free days',
  }[f.type];

  return (
    <Modal open wide onClose={onClose} title={offer ? `Edit ${offer.code}` : 'New offer'} footer={<>
      <Button variant="secondary" onClick={onClose}>Cancel</Button>
      <Button onClick={() => m.mutate()} loading={m.isPending} disabled={errors.length > 0}>Save offer</Button>
    </>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Code"><Input value={f.code} onChange={(e) => set('code', e.target.value.toUpperCase())} disabled={!!offer} placeholder="RECHARGE2K" /></Field>
        <Field label="Title"><Input value={f.title} onChange={(e) => set('title', e.target.value)} /></Field>
        <div className="sm:col-span-2"><Field label="Description (shown to customers)"><Textarea value={f.description} onChange={(e) => set('description', e.target.value)} /></Field></div>
        <Field label="Type">
          <Select value={f.type} onChange={(e) => set('type', e.target.value)} disabled={!!offer}>
            {Object.entries(OFFER_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
        <Field label={valueLabel}><Input type="number" min="0" value={f.value} onChange={(e) => set('value', e.target.value)} /></Field>
        {f.type === 'trial_price' && <Field label="Trial length (days)"><Input type="number" min="1" value={f.trialDays} onChange={(e) => set('trialDays', e.target.value)} /></Field>}
        {isRecharge && <Field label="Minimum recharge (₹)"><Input type="number" min="0" value={f.minRecharge} onChange={(e) => set('minRecharge', e.target.value)} /></Field>}
        {f.type === 'percent_off_recharge' && <Field label="Maximum extra credit (₹)"><Input type="number" min="0" value={f.maxDiscount} onChange={(e) => set('maxDiscount', e.target.value)} /></Field>}
        <Field label="Who can use it">
          <Select value={f.eligibility} onChange={(e) => set('eligibility', e.target.value)}>
            {Object.entries(ELIGIBILITY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
        <Field label="Uses per customer"><Input type="number" min="1" value={f.usageLimitPerCustomer} onChange={(e) => set('usageLimitPerCustomer', e.target.value)} /></Field>
        <Field label="Starts (IST)"><Input type="date" value={f.startDate} onChange={(e) => set('startDate', e.target.value)} /></Field>
        <Field label="Ends (IST, inclusive)"><Input type="date" value={f.endDate} onChange={(e) => set('endDate', e.target.value)} /></Field>
        <div className="sm:col-span-2"><Toggle checked={f.isActive} onChange={(v) => set('isActive', v)} label="Switched on" /></div>
        {errors.length > 0 && <ul className="list-disc pl-5 text-xs text-amber-700 sm:col-span-2">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
        {m.isError && <div className="sm:col-span-2"><ErrorBox error={m.error} /></div>}
      </div>
    </Modal>
  );
}
