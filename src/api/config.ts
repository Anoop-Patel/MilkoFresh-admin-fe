export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000/api';

/**
 * While true every request is answered by src/api/mock instead of the network.
 * To go live: set VITE_USE_MOCK=false, then delete src/api/mock and the
 * import in client.ts.
 */
export const USE_MOCK = (import.meta.env.VITE_USE_MOCK ?? 'true') === 'true';
