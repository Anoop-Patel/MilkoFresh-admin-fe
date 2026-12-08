import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Image as ImageIcon, Inbox, IndianRupee, MessageSquareWarning } from 'lucide-react';
import { complaintsApi } from '../api';
import type { Complaint, ComplaintStatus } from '../api/types';
import { Avatar, Badge, Button, Card, Empty, ErrorBox, Field, Input, Modal, PageHeader, Segmented, Spinner, StatCard, Tabs, Textarea } from '../components/ui';
import { useToast } from '../components/toast';
import { rupees, toPaise, uuid } from '../lib/format';
import { fmtDate, fmtDateTime } from '../lib/time';

type TabKey = ComplaintStatus | 'all';
const TYPE_TONE = { spoilt: 'red', leaked: 'amber', missed: 'blue', other: 'gray' } as const;

export function ComplaintsPage() {
  const [tab, setTab] = useState<TabKey>('open');
  // One fetch of everything, filtered locally, so the tab counts are always right
  const q = useQuery({ queryKey: ['complaints', 'all'], queryFn: () => complaintsApi.list() });
  const all = q.data ?? [];
  const count = (k: TabKey) => (k === 'all' ? all.length : all.filter((c) => c.status === k).length);
  const shown = tab === 'all' ? all : all.filter((c) => c.status === tab);
  const refunded = all.reduce((s, c) => s + (c.refundAmount ?? 0), 0);
  const [active, setActive] = useState<Complaint | null>(null);

  return (
    <>
      <PageHeader title="Complaints" badge={count('open') > 0 && <Badge tone="red" dot>{count('open')} open</Badge>} subtitle="Resolve with a note, or refund to the customer's wallet." />
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard icon={MessageSquareWarning} label="Open" value={count('open')} tone={count('open') ? 'red' : undefined} hint="Waiting for action" />
        <StatCard icon={CheckCircle2} label="Closed" value={count('resolved') + count('refunded')} tone="green" />
        <StatCard icon={IndianRupee} label="Refunded to wallets" value={rupees(refunded)} />
      </div>
      <div className="mb-4">
        <Tabs<TabKey>
          value={tab}
          onChange={setTab}
          tabs={[
            { key: 'open', label: 'Open', count: count('open'), icon: Inbox },
            { key: 'resolved', label: 'Resolved', count: count('resolved') },
            { key: 'refunded', label: 'Refunded', count: count('refunded') },
            { key: 'all', label: 'All', count: count('all') },
          ]}
        />
      </div>
      {q.isPending ? <Spinner /> : q.isError ? <ErrorBox error={q.error} /> : shown.length === 0 ? <Card><Empty>Nothing here.</Empty></Card> : (
        <div className="space-y-3">
          {shown.map((c) => (
            <Card key={c.id} className="flex items-start gap-4 p-4">
              {c.photoUrl ? (
                <a href={c.photoUrl} target="_blank" rel="noreferrer"><img src={c.photoUrl} alt="Complaint" className="size-20 rounded-xl border border-slate-200 object-cover" /></a>
              ) : (
                <div className="grid size-20 place-items-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-slate-400"><ImageIcon className="size-6" /></div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Avatar name={c.customerName} size="sm" />
                  <span className="font-medium">{c.customerName}</span>
                  <Badge tone={TYPE_TONE[c.type]} dot>{c.type}</Badge>
                  <span className="text-xs text-slate-500">Delivery {fmtDate(c.deliveryDate)} · raised {fmtDateTime(c.createdAt)}</span>
                </div>
                <p className="mt-1 text-sm text-slate-700">{c.description}</p>
                {c.status !== 'open' && (
                  <p className="mt-1 text-xs text-slate-500">
                    {c.status === 'refunded' ? `Refunded ${rupees(c.refundAmount ?? 0)}. ` : 'Resolved. '}{c.resolutionNote}
                  </p>
                )}
              </div>
              {c.status === 'open' ? <Button size="sm" onClick={() => setActive(c)}>Handle</Button> : <Badge tone={c.status === 'refunded' ? 'green' : 'gray'} dot>{c.status}</Badge>}
            </Card>
          ))}
        </div>
      )}
      {active && <ResolveModal complaint={active} onClose={() => setActive(null)} />}
    </>
  );
}

function ResolveModal({ complaint, onClose }: { complaint: Complaint; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [action, setAction] = useState<'resolve' | 'refund'>(complaint.type === 'other' ? 'resolve' : 'refund');
  const [note, setNote] = useState('');
  const [amount, setAmount] = useState('');
  const [key] = useState(uuid);
  const valid = note.trim() && (action === 'resolve' || Number(amount) > 0);
  const m = useMutation({
    mutationFn: () => complaintsApi.resolve(complaint.id, { action, note: note.trim(), refundAmount: action === 'refund' ? toPaise(Number(amount)) : undefined, idempotencyKey: key }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['complaints'] });
      qc.invalidateQueries({ queryKey: ['customers'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      toast(action === 'refund' ? `Refunded ${rupees(toPaise(Number(amount)))} to wallet` : 'Complaint resolved');
      onClose();
    },
  });
  return (
    <Modal open onClose={onClose} title={`Complaint from ${complaint.customerName}`} footer={<>
      <Button variant="secondary" onClick={onClose}>Cancel</Button>
      <Button onClick={() => m.mutate()} loading={m.isPending} disabled={!valid}>{action === 'refund' ? 'Refund and close' : 'Mark resolved'}</Button>
    </>}>
      <div className="space-y-4">
        <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-3 text-sm">{complaint.description}</p>
        <Segmented options={[{ key: 'refund', label: 'Refund to wallet' }, { key: 'resolve', label: 'Resolve, no refund' }]} value={action} onChange={setAction} />
        {action === 'refund' && <Field label="Refund amount (₹)"><Input type="number" min="1" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>}
        <Field label="Note (required)" hint="Visible to the customer."><Textarea value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        {m.isError && <ErrorBox error={m.error} />}
      </div>
    </Modal>
  );
}
