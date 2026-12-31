import { stringify } from "yaml";
import { type Fields, type Problem, parseWritten, type Refuse, type Unread } from "../shared/written.ts";
import { MEMBER, ROOT, type WrittenMember, type WrittenRoot } from "./tables.ts";

const CONFIG_FILE = "trueup.yaml";

export type ParsedConfig<Config> = { readonly kind: "valid"; readonly config: Config } | Unread;

const FORMAT = 1;

const parsedAfter = <Config>(
  { file, text }: { readonly file: string; readonly text: string },
  refuseMisfits: (written: Fields, refuse: Refuse) => void,
): ParsedConfig<Config> => {
  const parsed = parseWritten({ file, text, reads: FORMAT, strict: true }, (written, refuse) => {
    refuseMisfits(written, refuse);
    return written as Config;
  });
  return parsed.kind === "valid" ? { kind: "valid", config: parsed.value } : parsed;
};

const refuseWithoutZones = ({ zones, members }: Fields, refuse: Refuse): void => {
  if (zones !== undefined || members !== undefined) return;
  refuse("it lists neither zones nor members", "list the zones of this project, or its packages under members");
};

/** The file that holds the configuration: its name, the name it gets by mistake, and how it is read. */
export const CONFIG_FORMAT = {
  file: CONFIG_FILE,
  misnamedFile: "trueup.yml",
  misnamed: (file: string): Problem => ({
    file,
    says: `the configuration is read only from ${CONFIG_FILE}`,
    fix: `rename it to ${CONFIG_FILE}`,
  }),
  parseRoot: (file: string, text: string): ParsedConfig<WrittenRoot> =>
    parsedAfter({ file, text }, (written, refuse) => {
      ROOT.refuseIn(written, "", refuse);
      refuseWithoutZones(written, refuse);
    }),
  parseMember: (file: string, text: string): ParsedConfig<WrittenMember> =>
    parsedAfter({ file, text }, (written, refuse) => MEMBER.refuseIn(written, "", refuse)),
  /** The settings as the text of a file. They are not judged, so read the text back before it is written. */
  textOf: (settings: Readonly<Fields>): string =>
    stringify({ format: FORMAT, ...settings }, { lineWidth: 0, aliasDuplicateObjects: false }),
} as const;
