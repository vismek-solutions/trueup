import { type Item, priceOf } from "../catalog/prices.ts";

const PERCENT_OFF = new Map([["WINTER", 10]]);

export const totalOf = (basket: readonly Item[], codes: readonly string[]): number => {
  if (basket.length === 0) throw new Error("Your basket is empty. Put something in it before you pay.");

  const full = basket.reduce((sum, item) => sum + priceOf(item), 0);
  const percent = [...new Set(codes)].reduce((sum, code) => sum + (PERCENT_OFF.get(code) ?? 0), 0);
  return Math.round((full * (100 - percent)) / 100);
};
