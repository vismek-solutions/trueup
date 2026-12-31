import type { Problem } from "../shared/written.ts";
import type { Intent } from "./model.ts";

interface Limit {
  readonly most: number;
  readonly fix: string;
}

const NAME: Limit = { most: 100, fix: "choose a shorter name, and use it in the titles of its tests too" };
const SENTENCE: Limit = {
  most: 1000,
  fix: 'say it in one short sentence, and put the background under "about"',
};

// stands in a test title where the id of a claim would, so no claim can be called this
const TECHNICAL = "technical";

const overlongIn = ({ file, id, goal, claims }: Intent): readonly Problem[] => {
  const beyond = (holder: string, text: string, { most, fix }: Limit): readonly Problem[] => {
    const characters = [...text].length;
    if (characters <= most) return [];
    return [{ file, says: `${holder} has ${characters} characters, and it can have ${most} at most`, fix }];
  };

  return [
    ...beyond('"intent"', id, NAME),
    ...beyond('"goal"', goal, SENTENCE),
    ...claims.flatMap((claim) => [
      ...beyond(`claim "${claim.id}": "id"`, claim.id, NAME),
      ...beyond(`claim "${claim.id}": "says"`, claim.says, SENTENCE),
    ]),
  ];
};

const reservedIn = ({ file, id, claims }: Intent): readonly Problem[] =>
  claims
    .filter((claim) => claim.id === TECHNICAL)
    .map(() => ({
      file,
      says: `claim "${TECHNICAL}": [${id}/${TECHNICAL}] marks a test that proves no claim, so no claim can have this id`,
      fix: "choose another id, and use it in the titles of its tests too",
    }));

const STRAY = /[\0\p{Surrogate}]/u;

const strayIn = ({ file, goal, about = "", covers, claims }: Intent): readonly Problem[] => {
  const stray = (holder: string, text: string): readonly Problem[] => {
    const code = STRAY.exec(text)?.[0].codePointAt(0);
    if (code === undefined) return [];
    const named = `U+${code.toString(16).toUpperCase().padStart(4, "0")}`;
    return [
      {
        file,
        says: `${holder} holds ${named}, which stands for no character and gets lost in other programs`,
        fix: "take it out; between double quotes it can be written as an escape, such as \\0 or \\ud83d",
      },
    ];
  };

  return [
    ...stray('"goal"', goal),
    ...stray('"about"', about),
    ...stray('"covers"', covers.join("\n")),
    ...claims.flatMap(({ id, says }) => stray(`claim "${id}": "says"`, says)),
  ];
};

export const unfitIn = (intent: Intent): readonly Problem[] => [
  ...overlongIn(intent),
  ...reservedIn(intent),
  ...strayIn(intent),
];
