import { http } from '../client';
import { EP } from '../endpoints';
import type { AssignRouteRequest, Rider, RiderInput, RiderRoute } from '../types';

export const ridersApi = {
  list: () => http.get<Rider[]>(EP.riders),
  create: (body: RiderInput) => http.post<Rider>(EP.riders, body),
  update: (id: string, body: Partial<RiderInput>) => http.patch<Rider>(EP.rider(id), body),
  route: (id: string) => http.get<RiderRoute>(EP.riderRoute(id)),
  assignRoute: (id: string, body: AssignRouteRequest) => http.put<RiderRoute>(EP.riderRoute(id), body),
};
