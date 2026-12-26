export interface Row {
  readonly id: string;
}

export const run = (sql: string): readonly Row[] => [{ id: sql }];
