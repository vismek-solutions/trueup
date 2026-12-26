import { ordersOf } from "../../data/orders.ts";

export const ordersPage = (user: string): number => ordersOf(user).length;
