import { ribbon } from "../../../kit/trim.js";
import { clasped } from "../../../lib/pins.js";
import { badged } from "../../../lib/twinned.js";

export const right = (id: string): string => `${ribbon(id)}${clasped(id)}${badged(id)}`;
