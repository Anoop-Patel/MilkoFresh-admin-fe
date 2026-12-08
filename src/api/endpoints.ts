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
  customerWalletAdjust: (id: string) => `/admin/customers/${id}/wallet/adjustments`,

  riders: '/admin/riders',
  rider: (id: string) => `/admin/riders/${id}`,
  riderRoute: (id: string) => `/admin/riders/${id}/route`,

  demandTomorrow: '/admin/demand/tomorrow',
  demandTomorrowCsv: '/admin/demand/tomorrow.csv',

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
} as const;
