import { Label, Seal } from "../store/slip.js";
import type { Till } from "../store/slip.js";

export const slipFor = async ({ id }: import("../store/slip.js").Slip): Promise<string> => {
  const { tag } = await import("../store/bag.js");
  return `${tag}${id}`;
};

export const labelFor = ({ id }: Label): string => id;

export const tillFor = ({ id }: Till): string => id;

export const sealFor = (id: string): string => `${Seal.id}${id}`;
