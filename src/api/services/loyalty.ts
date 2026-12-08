import { http } from '../client';
import { EP } from '../endpoints';
import type { GrowthSettings, Milestone, MilestoneInput, Referral, ReferralStatus, RewardGrant, ScratchCard } from '../types';

export const loyaltyApi = {
  milestones: () => http.get<Milestone[]>(EP.milestones),
  createMilestone: (body: MilestoneInput) => http.post<Milestone>(EP.milestones, body),
  updateMilestone: (id: string, body: Partial<MilestoneInput>) => http.patch<Milestone>(EP.milestone(id), body),
  rewards: (q: { from?: string; to?: string } = {}) => http.get<RewardGrant[]>(EP.rewards, q),
  growthSettings: () => http.get<GrowthSettings>(EP.growthSettings),
  updateGrowthSettings: (body: GrowthSettings) => http.put<GrowthSettings>(EP.growthSettings, body),
  referrals: (status?: ReferralStatus) => http.get<Referral[]>(EP.referrals, { status }),
  scratchCards: () => http.get<ScratchCard[]>(EP.scratchCards),
};
