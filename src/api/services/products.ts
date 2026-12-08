import { http } from '../client';
import { EP } from '../endpoints';
import type { Product, ProductInput } from '../types';

export const productsApi = {
  list: () => http.get<Product[]>(EP.products),
  create: (body: ProductInput) => http.post<Product>(EP.products, body),
  update: (id: string, body: Partial<ProductInput>) => http.patch<Product>(EP.product(id), body),
};
