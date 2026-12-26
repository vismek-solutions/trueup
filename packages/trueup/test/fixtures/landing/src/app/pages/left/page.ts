import { badge, clasp } from "../../../kit/trim.js";
import { badged, clasped, ribboned } from "../../../lib/pins.js";

export const left = (id: string): string =>
  `${badge(id)}${badged(id)}${ribboned(id)}${clasp(id)}${clasped(id)}`;
