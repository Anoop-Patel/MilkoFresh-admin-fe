import { Cake, CupSoda, Droplet, Milk, Package, Square } from 'lucide-react';
import type { ProductCategory } from '../api/types';
import type { Icon } from '../components/ui';

export const CATEGORY_ICON: Record<ProductCategory, Icon> = {
  milk: Milk,
  curd: CupSoda,
  paneer: Square,
  ghee: Droplet,
  butter: Cake,
  other: Package,
};
