import { http } from '../client';
import { EP } from '../endpoints';
import type { AssignRouteRequest, Rider, RiderInput, RiderLeaderboardRow, RiderRoute, RiderShift, RiderSyncEvent, SyncDecision } from '../types';

export const ridersApi = {
  list: () => http.get<Rider[]>(EP.riders),
  create: (body: RiderInput) => http.post<Rider>(EP.riders, body),
  update: (id: string, body: Partial<RiderInput>) => http.patch<Rider>(EP.rider(id), body),
  route: (id: string) => http.get<RiderRoute>(EP.riderRoute(id)),
  assignRoute: (id: string, body: AssignRouteRequest) => http.put<RiderRoute>(EP.riderRoute(id), body),
  /** Cash, bottles and timing per rider for one IST date */
  shifts: (date: string) => http.get<RiderShift[]>(EP.riderShifts, { date }),
  leaderboard: (days = 30) => http.get<RiderLeaderboardRow[]>(EP.riderLeaderboard, { days }),
  syncEvents: (q: { date: string; decision?: SyncDecision }) => http.get<RiderSyncEvent[]>(EP.syncEvents, q),
};
