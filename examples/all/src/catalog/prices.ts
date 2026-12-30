const CENTS = { apple: 60, bread: 340, cheese: 799 };

export type Item = keyof typeof CENTS;

export const priceOf = (item: Item): number => CENTS[item];
