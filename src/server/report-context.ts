import { categories } from "../data/categories";
import type { ReportCategory } from "../lib/reports";

export const reportCategories = (): ReportCategory[] =>
  categories.map((c) => ({ id: c.id, name: c.name, capacity: c.capacity, price: c.price, distanceKm: c.distanceKm, ageGroups: c.ageGroups }));
