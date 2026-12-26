export interface Slip {
  readonly id: string;
}

export interface Label {
  readonly id: string;
}

export interface Seal {
  readonly id: string;
}

export const Seal: Seal = { id: "seal" };

export class Till {
  readonly id = "till";
}
