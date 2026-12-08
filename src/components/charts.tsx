import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, TrendingDown, TrendingUp } from 'lucide-react';
import { Line, LineChart, ResponsiveContainer } from 'recharts';
import { cx } from './ui';

export const CHART = {
  green: '#2e8b3e',
  blue: '#2563eb',
  teal: '#14b8a6',
  amber: '#f59e0b',
  red: '#ef4444',
  slate: '#94a3b8',
  grid: '#eef2f6',
  axis: { fontSize: 11, fill: '#94a3b8' },
};

/** Card with a green eyebrow ("OVER TIME") and a title, like the ESG home */
export function ChartCard({ eyebrow, title, to, actions, children, className }: { eyebrow: string; title: string; to?: string; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('flex flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]', className)}>
      <header className="mb-3 flex items-start justify-between gap-3">
        <div>
          <div className="text-[11px] font-semibold tracking-[0.12em] text-brand-600 uppercase">{eyebrow}</div>
          <h3 className="mt-0.5 font-semibold text-slate-900">{title}</h3>
        </div>
        <div className="flex items-center gap-2">
          {actions}
          {to && (
            <Link to={to} title="Open" className="grid size-8 place-items-center rounded-lg border border-slate-200 text-brand-600 hover:bg-brand-50">
              <ExternalLink className="size-4" />
            </Link>
          )}
        </div>
      </header>
      <div className="min-h-0 flex-1">{children}</div>
    </section>
  );
}

/** "+12.4%" pill. `goodWhenUp=false` for metrics where up is bad (failure rate) */
export function TrendPill({ change, goodWhenUp = true }: { change: number | null; goodWhenUp?: boolean }) {
  if (change === null || !isFinite(change)) return <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">new</span>;
  const up = change >= 0;
  const good = up === goodWhenUp || change === 0;
  const I = up ? TrendingUp : TrendingDown;
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold', good ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600')}>
      <I className="size-3" />
      {up ? '+' : ''}
      {(change * 100).toFixed(1)}%
    </span>
  );
}

export function Sparkline({ data, color = CHART.green }: { data: number[]; color?: string }) {
  return (
    <div className="h-8 w-24">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data.map((v, i) => ({ i, v }))}>
          <Line type="monotone" dataKey="v" stroke={color} strokeWidth={1.75} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Small range switcher: 7D 14D 30D */
export function RangeToggle<K extends string>({ options, value, onChange }: { options: K[]; value: K; onChange: (k: K) => void }) {
  return (
    <div className="inline-flex rounded-full border border-slate-200 bg-white p-1 shadow-xs">
      {options.map((o) => (
        <button
          key={o}
          onClick={() => onChange(o)}
          className={cx('rounded-full px-3.5 py-1 text-xs font-semibold', o === value ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900')}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

// ---------- Flow map (hub -> groups -> leaves), plain SVG ----------
export interface FlowGroup {
  id: string;
  label: string;
  value: number;
  children: { id: string; label: string; value: number }[];
}
export function FlowMap({ hubLabel, hubValue, groups, height = 340 }: { hubLabel: string; hubValue: string; groups: FlowGroup[]; height?: number }) {
  const W = 760;
  const H = height;
  const cx0 = W / 2;
  const cy0 = H / 2;
  const maxLeaf = Math.max(1, ...groups.flatMap((g) => g.children.map((c) => c.value)));
  const r1 = Math.min(W, H) * 0.24;
  const r2 = Math.min(W, H) * 0.24;
  const n = Math.max(1, groups.length);

  const nodes = groups.map((g, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n + (n === 2 ? Math.PI / 2 : 0);
    const gx = cx0 + Math.cos(a) * r1 * 1.25;
    const gy = cy0 + Math.sin(a) * r1;
    const k = g.children.length;
    const spread = Math.min(Math.PI * 0.9, 0.35 * Math.max(1, k - 1) + 0.3);
    const leaves = g.children.map((c, j) => {
      const la = a + (k === 1 ? 0 : -spread / 2 + (j * spread) / (k - 1));
      return { ...c, x: gx + Math.cos(la) * r2 * 1.35, y: gy + Math.sin(la) * r2 * 0.95, a: la };
    });
    return { ...g, x: gx, y: gy, a, leaves };
  });

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto block w-full max-w-4xl" role="img" aria-label="Order flow">
        {nodes.map((g) => (
          <g key={g.id}>
            <line x1={cx0} y1={cy0} x2={g.x} y2={g.y} stroke="#a5b4fc" strokeWidth={1.5} />
            {g.leaves.map((l) => (
              <path key={l.id} d={`M${g.x},${g.y} Q${(g.x + l.x) / 2 + 10},${(g.y + l.y) / 2 - 10} ${l.x},${l.y}`} fill="none" stroke="#bbf7d0" strokeWidth={1.25} />
            ))}
          </g>
        ))}
        {nodes.map((g) =>
          g.leaves.map((l) => {
            const right = Math.cos(l.a) >= 0;
            return (
              <g key={l.id}>
                <circle cx={l.x} cy={l.y} r={5 + (l.value / maxLeaf) * 6} fill={CHART.amber} fillOpacity={0.8} />
                <text x={l.x + (right ? 14 : -14)} y={l.y + 4} fontSize={11} fill="#475569" textAnchor={right ? 'start' : 'end'}>
                  {l.label} · {l.value}
                </text>
              </g>
            );
          }),
        )}
        {nodes.map((g) => (
          <g key={g.id}>
            <circle cx={g.x} cy={g.y} r={15} fill={CHART.blue} />
            <text x={g.x} y={g.y + 32} fontSize={12} fontWeight={600} fill="#0f172a" textAnchor="middle">{g.label}</text>
            <text x={g.x} y={g.y + 4} fontSize={10} fontWeight={700} fill="#fff" textAnchor="middle">{g.value}</text>
          </g>
        ))}
        <circle cx={cx0} cy={cy0} r={28} fill={CHART.green} />
        <text x={cx0} y={cy0 + 1} fontSize={13} fontWeight={700} fill="#fff" textAnchor="middle">{hubValue}</text>
        <text x={cx0} y={cy0 + 14} fontSize={8} fill="#dcfce7" textAnchor="middle">{hubLabel}</text>
      </svg>
      <div className="mt-2 flex justify-center gap-5 text-xs text-slate-600">
        <Legend color={CHART.green} label="Hub (orders)" />
        <Legend color={CHART.blue} label="Route (stops)" />
        <Legend color={CHART.amber} label="Product (units)" />
      </div>
    </div>
  );
}

export const Legend = ({ color, label }: { color: string; label: string }) => (
  <span className="inline-flex items-center gap-1.5">
    <span className="size-2.5 rounded-full" style={{ background: color }} />
    {label}
  </span>
);
