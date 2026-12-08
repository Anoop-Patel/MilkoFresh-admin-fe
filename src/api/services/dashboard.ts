import { http } from '../client';
import { EP } from '../endpoints';
import type { DailyReport, DashboardSummary } from '../types';

export const dashboardApi = {
  summary: () => http.get<DashboardSummary>(EP.dashboard),
};

export const reportsApi = {
  daily: (from: string, to: string) => http.get<DailyReport[]>(EP.reportsDaily, { from, to }),
};
