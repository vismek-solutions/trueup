import { labelFor, sealFor, slipFor, tillFor } from "../lib/slip.js";
import { type Label, Seal, type Slip, Till } from "../store/slip.js";

export const desk = async (slip: Slip, label: Label): Promise<string> =>
  `${await slipFor(slip)}${labelFor(label)}${tillFor(new Till())}${sealFor(Seal.id)}`;
