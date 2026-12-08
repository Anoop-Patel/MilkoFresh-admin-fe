import { http } from '../client';
import { EP } from '../endpoints';
import type { ActorType, AuditEvent } from '../types';

export const auditApi = {
  list: (q: { actorType?: ActorType; entityType?: string; entityId?: string; from?: string; to?: string } = {}) =>
    http.get<AuditEvent[]>(EP.audit, q),
};
