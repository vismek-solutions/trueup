import type { Intent, Problem } from "./model.ts";

interface Limit {
  readonly most: number;
  readonly fix: string;
}

const NAME: Limit = { most: 100, fix: "choose a shorter name, and use it in the titles of its tests too" };
const SENTENCE: Limit = {
  most: 1000,
  fix: 'say it in one short sentence, and put the background under "about"',
};

export const overlongIn = ({ file, id, goal, claims }: Intent): readonly Problem[] => {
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
