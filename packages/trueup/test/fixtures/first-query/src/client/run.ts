export const run = (sql: string): string[] => [sql];

export const escaped = (text: string): string => text.replaceAll("'", "''");
