import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus } from 'lucide-react';
import { productsApi } from '../api';
import type { Product, ProductCategory, ProductInput } from '../api/types';
import { Badge, Button, ErrorBox, Field, IconTile, Input, Modal, PageHeader, Panel, Select, Spinner, Table, Td, Toggle } from '../components/ui';
import { CATEGORY_ICON } from '../lib/icons';
import { errMsg, useToast } from '../components/toast';
import { rupees, toPaise } from '../lib/format';

const CATEGORIES: ProductCategory[] = ['milk', 'curd', 'paneer', 'ghee', 'butter', 'other'];
const blank: ProductInput = { name: '', category: 'milk', unit: '', price: 0, isActive: true, returnableBottle: false };

export function ProductsPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ['products'], queryFn: productsApi.list });
  const [editing, setEditing] = useState<Product | 'new' | null>(null);

  const toggle = useMutation({
    mutationFn: (p: Product) => productsApi.update(p.id, { isActive: !p.isActive }),
    onSuccess: (p) => {
      qc.invalidateQueries({ queryKey: ['products'] });
      toast(`${p.name} ${p.unit} is now ${p.isActive ? 'active' : 'inactive'}`);
    },
    onError: (e) => toast(errMsg(e), 'error'),
  });

  return (
    <>
      <PageHeader
        title="Products"
        subtitle="Inactive products are hidden from customers and cannot be added to new subscriptions."
        actions={<Button onClick={() => setEditing('new')}><Plus className="size-4" /> Add product</Button>}
      />
      <Panel title={`Catalogue · ${q.data?.length ?? 0} products`}>
        {q.isPending ? <Spinner /> : q.isError ? <ErrorBox error={q.error} /> : (
          <Table head={['Product', 'Category', 'Unit', 'Price', 'Bottle', 'Status', '']}>
            {q.data.map((p) => (
              <tr key={p.id} className={p.isActive ? '' : 'opacity-60'}>
                <Td><div className="flex items-center gap-3"><IconTile icon={CATEGORY_ICON[p.category]} size="sm" tone="brand" /><span className="font-medium">{p.name}</span></div></Td>
                <Td className="capitalize">{p.category}</Td>
                <Td>{p.unit}</Td>
                <Td className="font-medium">{rupees(p.price)}</Td>
                <Td>{p.returnableBottle ? <Badge tone="blue">Glass, returnable</Badge> : <span className="text-slate-400">—</span>}</Td>
                <Td><Toggle checked={p.isActive} onChange={() => toggle.mutate(p)} label={p.isActive ? 'Active' : 'Inactive'} /></Td>
                <Td className="text-right">
                  <Button variant="ghost" size="sm" onClick={() => setEditing(p)}><Pencil className="size-3.5" /> Edit</Button>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
      {editing && <ProductForm product={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function ProductForm({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [f, setF] = useState<ProductInput>(product ? { ...product } : blank);
  const [priceText, setPriceText] = useState(product ? String(product.price / 100) : '');
  const set = <K extends keyof ProductInput>(k: K, v: ProductInput[K]) => setF((x) => ({ ...x, [k]: v }));

  const save = useMutation({
    mutationFn: () => {
      const body = { ...f, name: f.name.trim(), unit: f.unit.trim(), price: toPaise(Number(priceText)) };
      return product ? productsApi.update(product.id, body) : productsApi.create(body);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['products'] });
      toast(product ? 'Product updated' : 'Product added');
      onClose();
    },
  });

  const priceOk = Number(priceText) > 0;
  return (
    <Modal
      open
      onClose={onClose}
      title={product ? `Edit ${product.name}` : 'Add product'}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!f.name.trim() || !f.unit.trim() || !priceOk}>Save</Button>
      </>}
    >
      <div className="space-y-4">
        <Field label="Name"><Input value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="A2 Desi Cow Milk" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Category">
            <Select value={f.category} onChange={(e) => set('category', e.target.value as ProductCategory)}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
          </Field>
          <Field label="Unit" hint="e.g. 500 ml, 1 L, 200 g"><Input value={f.unit} onChange={(e) => set('unit', e.target.value)} /></Field>
        </div>
        <Field label="Price (₹)" hint={product ? 'A new price applies from the next order that is not yet locked.' : undefined} error={priceText && !priceOk ? 'Enter a price above 0' : undefined}>
          <Input type="number" min="0" step="0.5" value={priceText} onChange={(e) => setPriceText(e.target.value)} />
        </Field>
        <div className="flex gap-6">
          <Toggle checked={f.isActive} onChange={(v) => set('isActive', v)} label="Active" />
          <Toggle checked={f.returnableBottle} onChange={(v) => set('returnableBottle', v)} label="Returnable glass bottle" />
        </div>
        {save.isError && <ErrorBox error={save.error} />}
      </div>
    </Modal>
  );
}
