# MilkoFresh Admin (web)

Admin panel for a daily milk subscription business: products, customers and wallets, tomorrow's demand sheet, riders and routes, live delivery status, offers, complaints, reports and settings.

Stack: Vite, React 19, TypeScript, Tailwind CSS v4, React Router, TanStack Query, Recharts.

## Run it

```bash
npm install
cp .env.example .env   # VITE_USE_MOCK=true by default
npm run dev            # http://localhost:5173
```

Mock login: `admin@milkofresh.test` / `admin123`.

## How the API layer works

```
src/api/
  types.ts        API contract: every request/response shape the backend must return
  endpoints.ts    every admin endpoint path
  client.ts       fetch wrapper (auth token, Idempotency-Key header, errors)
  services/*.ts   functions the pages call, e.g. productsApi.list()
  mock/           DUMMY backend: in-memory data + a router answering the same paths
```

Pages only call `services/*`. The services only call `client.ts`. When `VITE_USE_MOCK=true`, `client.ts` sends the request to `mock/router.ts` instead of the network, so nothing else changes when the real backend arrives.

**Switching to the real backend**

1. Set `VITE_API_BASE_URL` to the backend and `VITE_USE_MOCK=false`.
2. Delete `src/api/mock/` and the `USE_MOCK` branch in `src/api/client.ts`.

Mock data lives in memory, so a page reload resets it.

### Conventions the backend must follow

- Money is integer **paise** (₹60 = `6000`).
- Dates are IST calendar dates `YYYY-MM-DD`; timestamps are ISO-8601 with offset.
- Cutoff, lockout and "locked" flags are decided by the **server clock in IST**. The UI only displays them.
- Wallet adjustments and complaint refunds send an `Idempotency-Key` header (and `idempotencyKey` in the body). The same key must never apply twice.
- Once tomorrow's demand sheet locks, it stays locked even if the cutoff setting changes.

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| POST | `/admin/auth/login` | Sign in, returns token |
| GET | `/admin/auth/me` | Current admin |
| GET | `/admin/dashboard` | Headline metrics |
| GET/POST | `/admin/products` | List / add products |
| PATCH | `/admin/products/:id` | Edit, set price, active/inactive |
| GET | `/admin/customers?search&riderId&lowBalance&page&pageSize` | Customers with subscriptions and wallet |
| GET | `/admin/customers/:id` | One customer |
| GET | `/admin/customers/:id/wallet` | Wallet statement |
| POST | `/admin/customers/:id/wallet/adjustments` | Manual credit/debit, reason required |
| GET/POST | `/admin/riders` | List / add riders |
| PATCH | `/admin/riders/:id` | Edit rider |
| GET/PUT | `/admin/riders/:id/route` | Read / set ordered customer list |
| GET | `/admin/demand/tomorrow` | Procurement and packing sheet |
| GET | `/admin/deliveries/today` | Per-route delivered / pending / not delivered |
| GET | `/admin/deliveries/today/:riderId` | Stops of one route |
| GET/PUT | `/admin/settings` | Cutoff, delivery window, lockout |
| GET/POST | `/admin/offers` | List / create offers |
| PATCH | `/admin/offers/:id` | Edit, schedule, switch off |
| GET | `/admin/offers/stats` | Customers used and discount per offer |
| GET | `/admin/complaints?status` | Complaint queue |
| POST | `/admin/complaints/:id/resolution` | Resolve or refund to wallet |
| GET | `/admin/reports/daily?from&to` | Daily revenue and not-delivered rate |
| GET | `/admin/customers/:id/orders` | Order tracking: last 7 days to day after tomorrow |
| GET | `/admin/finance/summary?from&to` | Turnover, collections, net revenue, wallet float, money out, by product and method |
| GET | `/admin/finance/payments?from&to&status` | Razorpay wallet recharges with verification source |

## Notes

- Today's deliveries and the open demand sheet poll every 10–15 s, so they update while riders work. Server-sent events can replace polling later.
- The dashboard leads with the **on-time delivery rate**, the share of planned stops delivered before the lockout.
- Dummy products are modelled on a real A2 dairy catalogue; prices of curd and 500 ml milk are invented.

## AI usage

Scaffolding, mock data and UI pages were written with Claude Code and reviewed by hand.
