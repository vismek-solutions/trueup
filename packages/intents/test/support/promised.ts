import { type Project, projectFrom } from "./project.ts";

export const INTENT = ".intents/sample.yaml";
export const TERMS = ".intents/terms.yaml";
export const TESTS = "test/price.test.ts";

export const COMMITTED = {
  [INTENT]: `intent: sample
goal: A shopper sees what the basket costs in €.
covers: ["src/**"]
claims:
  - id: clean
    says: The prices are added up.
    check: test
  - id: judged
    says: The total is easy to find.
    check: person
`,
  [TERMS]: "price: What one item costs.\nrefund: Money given back.\n",
  [TESTS]: `it("[sample/clean] adds two prices", () => {});
it("[sample/clean] adds no price", () => {});
`,
};

export const promisedProject = (): Project => {
  const project = projectFrom("clean");
  for (const [file, text] of Object.entries(COMMITTED)) project.write(file, text);
  project.commit();
  return project;
};

export const changeIn = (project: Project, file: keyof typeof COMMITTED, [from, to]: readonly [string, string]): void => {
  if (!COMMITTED[file].includes(from)) throw new Error(`${file} does not hold "${from}"`);
  project.write(file, COMMITTED[file].replace(from, to));
};
