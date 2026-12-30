import { type Item, priceOf } from "../catalog/prices.ts";

export const labelFor = (item: Item): string => `${item} ${(priceOf(item) / 100).toFixed(2)}`;
