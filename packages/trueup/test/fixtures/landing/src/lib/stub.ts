import { Stub } from "../store/stub.js";

export const stubFor = (): string => new Stub().id;
