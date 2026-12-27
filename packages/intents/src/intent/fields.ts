import { parseDocument } from "yaml";

export type Fields = Record<string, unknown>;
export type Refuse = (says: string, fix: string) => void;

export const isFields = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const isText = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";

export const readFields = (text: string, refuse: Refuse): Fields | undefined => {
  const document = parseDocument(text);
  for (const { message } of document.errors) {
    refuse(`it is not valid YAML: ${message.replace(/:?\n.*/s, "")}`, "correct the line it names");
  }
  if (document.errors.length > 0) return undefined;

  const written: unknown = document.toJS();
  return isFields(written) ? written : {};
};
