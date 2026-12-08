import { http } from '../client';
import { EP } from '../endpoints';
import type { Complaint, ComplaintStatus, Offer, OfferInput, OfferStats, ResolveComplaintRequest } from '../types';

export const offersApi = {
  list: () => http.get<Offer[]>(EP.offers),
  create: (body: OfferInput) => http.post<Offer>(EP.offers, body),
  update: (id: string, body: Partial<OfferInput>) => http.patch<Offer>(EP.offer(id), body),
  stats: () => http.get<OfferStats[]>(EP.offerStats),
};

export const complaintsApi = {
  list: (status?: ComplaintStatus) => http.get<Complaint[]>(EP.complaints, { status }),
  resolve: (id: string, body: ResolveComplaintRequest) =>
    http.post<Complaint>(EP.complaintResolve(id), body, body.idempotencyKey),
};
