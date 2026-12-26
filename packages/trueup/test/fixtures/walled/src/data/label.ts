import { format } from "node:util";

export const orderLabel = (id: string) => format("Order %s", id);
