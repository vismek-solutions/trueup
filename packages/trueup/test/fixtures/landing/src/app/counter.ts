import { stubFor } from "../lib/stub.js";
import { Stub } from "../store/stub.js";

export const counter = (): string => `${stubFor()}${new Stub().id}`;
