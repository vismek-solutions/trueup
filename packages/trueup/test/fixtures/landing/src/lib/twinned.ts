import { basketFor } from "./basket.js";

export const twinned = (id: string): string => basketFor(id);

export const badged = (id: string): string => `twin ${id}`;
