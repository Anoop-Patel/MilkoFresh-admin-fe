import { BadgeIndianRupee, BarChart3, Bike, ClipboardList, Gauge, Gift, History, MessageSquareWarning, Package, Settings, Tag, Trophy, Truck, Users } from 'lucide-react';
import type { Icon } from '../components/ui';

export type NavItem = { to: string; label: string; icon: Icon; end?: boolean; keywords?: string };
export const NAV: { group: string; items: NavItem[] }[] = [
  { group: 'Overview', items: [
    { to: '/', label: 'Dashboard', icon: Gauge, end: true, keywords: 'home' },
    { to: '/finance', label: 'Finance', icon: BadgeIndianRupee, keywords: 'money turnover revenue collections razorpay payments wallet float refunds' },
    { to: '/reports', label: 'Reports', icon: BarChart3, keywords: 'revenue not delivered rate wastage waste spoilt returned' },
  ] },
  { group: 'Operations', items: [
    { to: '/deliveries', label: "Today's deliveries", icon: Truck, keywords: 'routes status lockout' },
    { to: '/demand', label: "Tomorrow's demand", icon: ClipboardList, keywords: 'procurement packing csv cutoff forecast festival buffer' },
    { to: '/riders', label: 'Riders & routes', icon: Bike, keywords: 'assign route' },
    { to: '/rider-performance', label: 'Rider performance', icon: Trophy, keywords: 'cash cod bottles shift settlement leaderboard offline sync late' },
  ] },
  { group: 'Customers', items: [
    { to: '/customers', label: 'Customers', icon: Users, keywords: 'wallet subscription credit debit' },
    { to: '/complaints', label: 'Complaints', icon: MessageSquareWarning, keywords: 'refund spoilt leaked missed' },
  ] },
  { group: 'Catalogue & growth', items: [
    { to: '/products', label: 'Products', icon: Package, keywords: 'price catalogue' },
    { to: '/offers', label: 'Offers', icon: Tag, keywords: 'discount promo trial' },
    { to: '/loyalty', label: 'Rewards & growth', icon: Gift, keywords: 'milestone streak badge referral silver gold level scratch card cashback' },
  ] },
  { group: 'System', items: [
    { to: '/settings', label: 'Settings', icon: Settings, keywords: 'cutoff lockout time grace festival buffer' },
    { to: '/audit', label: 'Audit log', icon: History, keywords: 'history who changed activity' },
  ] },
];
export const ALL_PAGES = NAV.flatMap((g) => g.items.map((i) => ({ ...i, group: g.group })));
