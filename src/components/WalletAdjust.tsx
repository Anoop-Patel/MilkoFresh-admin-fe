import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { customersApi } from '../api';
import type { Customer } from '../api/types';
import { Button, ErrorBox, Field, Input, Modal, Segmented, Textarea } from './ui';
import { useToast } from './toast';
import { rupees, toPaise, uuid } from '../lib/format';

export function WalletAdjust({ customer, onClose }: { customer: Customer; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [direction, setDirection] = useState<'credit' | 'debit'>('credit');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  // One key per form, so a double click or retry never adjusts twice
  const [key] = useState(uuid);

  const paise = toPaise(Number(amount));
  const tooMuch = direction === 'debit' && paise > customer.walletBalance;
  const valid = paise > 0 && reason.trim().length >= 5 && !tooMuch;

  const m = useMutation({
    mutationFn: () => customersApi.adjustWallet(customer.id, { direction, amount: paise, reason: reason.trim(), idempotencyKey: key }),
    onSuccess: (e) => {
      qc.invalidateQueries({ queryKey: ['customers'] });
      qc.invalidateQueries({ queryKey: ['wallet', customer.id] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      toast(`${rupees(e.amount, { sign: true })} applied. New balance ${rupees(e.balanceAfter)}`);
      onClose();
    },
  });

  return (
    <Modal
      open
      onClose={onClose}
      title={`Adjust wallet: ${customer.name}`}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button variant={direction === 'debit' ? 'danger' : 'primary'} onClick={() => m.mutate()} loading={m.isPending} disabled={!valid}>
          {direction === 'credit' ? 'Credit' : 'Debit'} {paise > 0 ? rupees(paise) : ''}
        </Button>
      </>}
    >
      <div className="space-y-4">
        <Segmented options={[{ key: 'credit', label: 'Credit' }, { key: 'debit', label: 'Debit' }]} value={direction} onChange={setDirection} />
        <Field label="Amount (₹)" error={tooMuch ? `Balance is only ${rupees(customer.walletBalance)}` : undefined}>
          <Input type="number" min="1" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
        </Field>
        <Field label="Reason (required)" hint="Shown on the customer's statement and kept for audit.">
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Goodwill credit for late delivery on 6 Dec" />
        </Field>
        <div className="text-sm text-slate-500">
          Balance after: <b className="text-slate-800">{rupees(customer.walletBalance + (direction === 'credit' ? paise || 0 : -(paise || 0)))}</b>
        </div>
        {m.isError && <ErrorBox error={m.error} />}
      </div>
    </Modal>
  );
}
