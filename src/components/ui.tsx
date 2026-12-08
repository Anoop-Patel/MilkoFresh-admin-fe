import { useEffect, type ButtonHTMLAttributes, type ComponentType, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { ArrowLeft, Loader2, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');
export type Icon = ComponentType<{ className?: string }>;

// ---------- Buttons ----------
type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';
const variants: Record<Variant, string> = {
  primary: 'bg-brand-600 text-white shadow-sm hover:bg-brand-700 disabled:bg-brand-600/50',
  secondary: 'bg-white text-slate-700 border border-slate-200 shadow-xs hover:bg-slate-50 hover:border-slate-300 disabled:opacity-50',
  danger: 'bg-red-600 text-white shadow-sm hover:bg-red-700 disabled:bg-red-600/50',
  ghost: 'text-slate-600 hover:bg-slate-100 disabled:opacity-50',
};
export function Button({
  variant = 'primary',
  size = 'md',
  loading,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md'; loading?: boolean }) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={cx(
        'inline-flex items-center justify-center gap-1.5 rounded-full font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed',
        size === 'sm' ? 'px-3 py-1 text-xs' : 'px-4 py-2 text-sm',
        variants[variant],
        className,
      )}
    >
      {loading && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

// ---------- Surfaces ----------
export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx('rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]', className)}>{children}</div>;
}

/** Small uppercase heading, e.g. "LATEST RUNS" */
export function SectionTitle({ children, action, className }: { children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx('flex items-center justify-between gap-3', className)}>
      <h2 className="text-xs font-semibold tracking-[0.08em] text-slate-500 uppercase">{children}</h2>
      {action && <div className="text-sm">{action}</div>}
    </div>
  );
}

/** Card with an uppercase title bar */
export function Panel({ title, action, children, className, bodyClassName }: { title: ReactNode; action?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string }) {
  return (
    <Card className={className}>
      <SectionTitle action={action} className="border-b border-slate-100 px-5 py-3.5">{title}</SectionTitle>
      <div className={bodyClassName}>{children}</div>
    </Card>
  );
}

/** Square tinted tile holding an icon */
export function IconTile({ icon: I, tone = 'slate', size = 'md' }: { icon: Icon; tone?: 'slate' | 'brand' | 'green' | 'amber' | 'red'; size?: 'sm' | 'md' | 'lg' }) {
  const t = {
    slate: 'bg-slate-100 text-slate-600',
    brand: 'bg-brand-50 text-brand-600',
    green: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    red: 'bg-red-50 text-red-600',
  }[tone];
  const s = { sm: 'size-8 rounded-lg', md: 'size-10 rounded-xl', lg: 'size-12 rounded-xl' }[size];
  return (
    <div className={cx('grid shrink-0 place-items-center', s, t)}>
      <I className={size === 'lg' ? 'size-6' : size === 'sm' ? 'size-4' : 'size-5'} />
    </div>
  );
}

// ---------- Status ----------
const tones = {
  gray: 'bg-slate-50 text-slate-600 border-slate-200',
  green: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  red: 'bg-red-50 text-red-700 border-red-200',
  amber: 'bg-amber-50 text-amber-700 border-amber-200',
  blue: 'bg-brand-50 text-brand-700 border-brand-100',
};
const dots = { gray: 'bg-slate-400', green: 'bg-emerald-500', red: 'bg-red-500', amber: 'bg-amber-500', blue: 'bg-brand-500' };
export type Tone = keyof typeof tones;

export function Badge({ tone = 'gray', dot, children }: { tone?: Tone; dot?: boolean; children: ReactNode }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap', tones[tone])}>
      {dot && <span className={cx('size-1.5 rounded-full', dots[tone])} />}
      {children}
    </span>
  );
}

/** Small grey counter, e.g. next to a tab label */
export const Count = ({ children, active }: { children: ReactNode; active?: boolean }) => (
  <span className={cx('grid min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-semibold', active ? 'bg-slate-800 text-white' : 'bg-slate-200/70 text-slate-600')}>
    {children}
  </span>
);

export function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' }) {
  const initials = name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  return (
    <span className={cx('grid shrink-0 place-items-center rounded-full border border-slate-200 bg-slate-50 font-semibold text-slate-600', size === 'sm' ? 'size-7 text-[10px]' : 'size-9 text-xs')}>
      {initials}
    </span>
  );
}

// ---------- Page header ----------
export function PageHeader({
  title,
  subtitle,
  actions,
  badge,
  back,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  badge?: ReactNode;
  back?: boolean;
}) {
  const navigate = useNavigate();
  return (
    <div className="-mx-6 -mt-6 mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-6 py-4">
      <div className="flex min-w-0 items-center gap-3">
        {back && (
          <button onClick={() => navigate(-1)} className="grid size-9 place-items-center rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50" aria-label="Back">
            <ArrowLeft className="size-4" />
          </button>
        )}
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <h1 className="truncate text-lg font-semibold text-slate-900">{title}</h1>
            {badge}
          </div>
          {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

// ---------- Stat tile (icon tile + label + value + faint watermark) ----------
export function StatCard({
  label,
  value,
  hint,
  tone,
  icon,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: 'red' | 'green' | 'amber';
  icon?: Icon;
}) {
  const I = icon;
  return (
    <Card className="relative overflow-hidden p-4">
      <div className="flex items-start gap-3">
        {I && <IconTile icon={I} tone={tone === 'red' ? 'red' : tone === 'green' ? 'green' : tone === 'amber' ? 'amber' : 'slate'} />}
        <div className="min-w-0">
          <div className="text-[13px] text-slate-500">{label}</div>
          <div className={cx('mt-0.5 text-xl font-semibold', tone === 'red' ? 'text-red-600' : tone === 'green' ? 'text-emerald-600' : tone === 'amber' ? 'text-amber-600' : 'text-slate-900')}>
            {value}
          </div>
          {hint && <div className="mt-0.5 text-xs text-slate-400">{hint}</div>}
        </div>
      </div>
      {I && <I className="pointer-events-none absolute -right-2 -bottom-3 size-16 text-slate-100" />}
    </Card>
  );
}

// ---------- Tabs (segmented, with counts) ----------
export function Tabs<K extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { key: K; label: string; count?: number; icon?: Icon }[];
  value: K;
  onChange: (k: K) => void;
}) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
      {tabs.map((t) => {
        const active = t.key === value;
        const I = t.icon;
        return (
          <button
            key={t.key}
            onClick={() => onChange(t.key)}
            className={cx(
              'inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm transition-colors',
              active ? 'bg-white font-medium text-slate-900 shadow-sm ring-1 ring-slate-200' : 'text-slate-500 hover:text-slate-800',
            )}
          >
            {I && <I className="size-4" />}
            {t.label}
            {t.count !== undefined && <Count active={active}>{t.count}</Count>}
          </button>
        );
      })}
    </div>
  );
}

// ---------- Feedback ----------
export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
      <Loader2 className="size-5 animate-spin" /> {label}
    </div>
  );
}

export function ErrorBox({ error }: { error: unknown }) {
  const msg = error instanceof Error ? error.message : 'Something went wrong';
  return <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{msg}</div>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="py-12 text-center text-sm text-slate-500">{children}</div>;
}

/** Dashed callout, like a "how it works" note */
export function Callout({ icon: I, tone = 'slate', children }: { icon?: Icon; tone?: 'slate' | 'green' | 'red' | 'amber'; children: ReactNode }) {
  const t = {
    slate: 'border-slate-300 bg-slate-50/60 text-slate-700',
    green: 'border-emerald-300 bg-emerald-50/60 text-emerald-800',
    red: 'border-red-300 bg-red-50/60 text-red-800',
    amber: 'border-amber-300 bg-amber-50/60 text-amber-800',
  }[tone];
  return (
    <div className={cx('flex items-start gap-3 rounded-2xl border border-dashed px-5 py-4 text-sm', t)}>
      {I && <I className="mt-0.5 size-5 shrink-0" />}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

// ---------- Forms ----------
export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-xs text-red-600">{error}</span> : hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}
const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm shadow-xs placeholder:text-slate-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-100 focus:outline-none disabled:bg-slate-50';
/** Full width unless the caller sets its own width class (w-36, w-52, ...) */
const fieldCls = (extra?: string) => cx(/(^|\s)w-/.test(extra ?? '') ? inputCls.replace('w-full ', '') : inputCls, extra);
export const Input = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={fieldCls(p.className)} />;
export const Textarea = (p: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea rows={3} {...p} className={fieldCls(p.className)} />;
export const Select = (p: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={fieldCls(p.className)} />;

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={(e) => { e.stopPropagation(); onChange(!checked); }} className="inline-flex items-center gap-2 text-sm">
      <span className={cx('relative h-5 w-9 rounded-full transition-colors', checked ? 'bg-emerald-500' : 'bg-slate-300')}>
        <span className={cx('absolute top-0.5 size-4 rounded-full bg-white shadow transition-all', checked ? 'left-4.5' : 'left-0.5')} />
      </span>
      {label}
    </button>
  );
}

/** Two-option segmented control */
export function Segmented<K extends string>({ options, value, onChange }: { options: { key: K; label: string }[]; value: K; onChange: (k: K) => void }) {
  return (
    <div className="grid grid-flow-col gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          onClick={() => onChange(o.key)}
          className={cx('rounded-lg px-3 py-1.5 text-sm', o.key === value ? 'bg-white font-medium text-slate-900 shadow-sm ring-1 ring-slate-200' : 'text-slate-500')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ---------- Modal ----------
export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/30 p-4 pt-[7vh] backdrop-blur-[2px]" onMouseDown={onClose}>
      <div className={cx('w-full rounded-2xl border border-slate-200 bg-white shadow-2xl', wide ? 'max-w-4xl' : 'max-w-lg')} onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h2 className="font-semibold text-slate-900">{title}</h2>
          <button onClick={onClose} className="grid size-8 place-items-center rounded-full text-slate-400 hover:bg-slate-100" aria-label="Close">
            <X className="size-4" />
          </button>
        </div>
        <div className="max-h-[72vh] overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 rounded-b-2xl border-t border-slate-100 bg-slate-50/60 px-6 py-3.5">{footer}</div>}
      </div>
    </div>
  );
}

// ---------- Table ----------
export function Table({ head, children }: { head: ReactNode[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-100 text-[11px] tracking-[0.06em] text-slate-500 uppercase">
          <tr>
            {head.map((h, i) => (
              <th key={i} className="px-5 py-3 font-semibold whitespace-nowrap">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">{children}</tbody>
      </table>
    </div>
  );
}
export const Td = ({ children, className }: { children?: ReactNode; className?: string }) => <td className={cx('px-5 py-3.5 align-middle', className)}>{children}</td>;
