import { messageLines } from "../../report/lines.ts";
import { tagged } from "../tags.ts";

export const claimLines = (against: readonly string[], closing: readonly string[]): readonly string[] =>
  tagged("claims", [
    ...(against.length === 0
      ? ["none"]
      : against.flatMap((said) => messageLines({ message: said, head: "* ", indent: "  " }))),
    ...closing,
  ]);
