import { http, tokenStore } from '../client';
import { EP } from '../endpoints';
import type { AdminUser, LoginRequest, LoginResponse } from '../types';

export const authApi = {
  async login(body: LoginRequest) {
    const res = await http.post<LoginResponse>(EP.login, body);
    tokenStore.set(res.token);
    return res;
  },
  me: () => http.get<AdminUser>(EP.me),
  logout: () => tokenStore.clear(),
};
