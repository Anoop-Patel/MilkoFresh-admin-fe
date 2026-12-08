import { http } from '../client';
import { EP } from '../endpoints';
import type { DeliveryStop, DemandSheet, Settings, TodayStatus } from '../types';

export const demandApi = {
  tomorrow: () => http.get<DemandSheet>(EP.demandTomorrow),
};

export const deliveriesApi = {
  today: () => http.get<TodayStatus>(EP.deliveriesToday),
  routeStops: (riderId: string) => http.get<DeliveryStop[]>(EP.deliveriesTodayRoute(riderId)),
};

export const settingsApi = {
  get: () => http.get<Settings>(EP.settings),
  update: (body: Partial<Settings>) => http.put<Settings>(EP.settings, body),
};
