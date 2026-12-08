import { http } from '../client';
import { EP } from '../endpoints';
import type { DeliveryStop, DemandForecast, DemandSheet, Settings, TodayStatus, WastageReport } from '../types';

export const demandApi = {
  tomorrow: () => http.get<DemandSheet>(EP.demandTomorrow),
  /** Forecast for a delivery date (default: tomorrow) */
  forecast: (date?: string) => http.get<DemandForecast>(EP.demandForecast, { date }),
};

export const deliveriesApi = {
  today: () => http.get<TodayStatus>(EP.deliveriesToday),
  routeStops: (riderId: string) => http.get<DeliveryStop[]>(EP.deliveriesTodayRoute(riderId)),
};

export const settingsApi = {
  get: () => http.get<Settings>(EP.settings),
  update: (body: Partial<Settings>) => http.put<Settings>(EP.settings, body),
};

export const wastageApi = {
  report: (from: string, to: string) => http.get<WastageReport>(EP.wastage, { from, to }),
};
