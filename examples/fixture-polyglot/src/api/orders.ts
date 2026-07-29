import { requireAuth } from "./auth";

export interface Order {
  id: string;
  total: number;
}

export function createOrder(token: string, total: number): Order {
  if (!requireAuth(token)) throw new Error("unauthorized");
  return { id: "fixture-order-1", total };
}
