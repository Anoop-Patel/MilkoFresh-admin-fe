/** Every admin endpoint the backend must implement. */
export const EP = {
  login: '/admin/auth/login',
  me: '/admin/auth/me',

  dashboard: '/admin/dashboard',

  products: '/admin/products',
  product: (id: string) => `/admin/products/${id}`,

  customers: '/admin/customers',
  customer: (id: string) => `/admin/customers/${id}`,
  customerWallet: (id: string) => `/admin/customers/${id}/wallet`,
  customerOrders: (id: string) => `/admin/customers/${id}/orders`,
  customerActions: (id: string) => `/admin/customers/${id}/actions`,
  customerRewards: (id: string) => `/admin/customers/${id}/rewards`,
  customerWalletAdjust: (id: string) => `/admin/customers/${id}/wallet/adjustments`,

  riders: '/admin/riders',
  rider: (id: string) => `/admin/riders/${id}`,
  riderRoute: (id: string) => `/admin/riders/${id}/route`,
  riderShifts: '/admin/riders/shifts',
  riderLeaderboard: '/admin/riders/leaderboard',
  syncEvents: '/admin/sync-events',

  demandTomorrow: '/admin/demand/tomorrow',
  demandTomorrowCsv: '/admin/demand/tomorrow.csv',
  demandForecast: '/admin/demand/forecast',

  deliveriesToday: '/admin/deliveries/today',
  deliveriesTodayRoute: (riderId: string) => `/admin/deliveries/today/${riderId}`,

  settings: '/admin/settings',

  offers: '/admin/offers',
  offer: (id: string) => `/admin/offers/${id}`,
  offerStats: '/admin/offers/stats',

  complaints: '/admin/complaints',
  complaintResolve: (id: string) => `/admin/complaints/${id}/resolution`,

  reportsDaily: '/admin/reports/daily',

  financeSummary: '/admin/finance/summary',
  financePayments: '/admin/finance/payments',
  wastage: '/admin/reports/wastage',

  milestones: '/admin/milestones',
  milestone: (id: string) => `/admin/milestones/${id}`,
  rewards: '/admin/rewards',
  growthSettings: '/admin/growth/settings',
  referrals: '/admin/growth/referrals',
  scratchCards: '/admin/growth/scratch-cards',

  audit: '/admin/audit',
} as const;
