import { keyIn } from "../shared/place.ts";
import { type Fields, isFields, isText, type Refuse } from "../shared/written.ts";

export interface Shape<Value> {
  readonly expects: string;
  readonly fits: (value: unknown) => boolean;
  readonly refuseIn: (value: unknown, at: string, refuse: Refuse) => void;
  /** Never set. It carries the type of what a fitting value holds. */
  readonly holds?: Value;
}

export type Held<Written> = Written extends Shape<infer Value> ? Value : never;

export type Shapes = Readonly<Record<string, Shape<unknown>>>;

export type HeldBy<Needed extends Shapes, Extra extends Shapes> = {
  readonly [Key in keyof Needed]: Held<Needed[Key]>;
} & {
  readonly [Key in keyof Extra]?: Held<Extra[Key]> | undefined;
};

interface Kind<Raw> {
  readonly expects: string;
  readonly fix: string;
  readonly fits: (value: unknown) => value is Raw;
}

type LookInto<Raw> = (value: Raw, at: string, refuse: Refuse) => void;

const shapeOf = <Raw, Value = Raw>(
  { expects, fix, fits }: Kind<Raw>,
  lookInto: LookInto<Raw> = () => {},
): Shape<Value> => ({
  expects,
  fits,
  refuseIn: (value, at, refuse) => {
    if (fits(value)) lookInto(value, at, refuse);
    else refuse(`"${at}" is not ${expects}`, fix, at);
  },
});

const isAmount = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

const isList = (value: unknown): value is readonly unknown[] => Array.isArray(value);

export const text = shapeOf({
  expects: "a text",
  fix: "write some words, in quotes when they look like a number or start with a sign such as * or @",
  fits: isText,
});

export const amount = shapeOf({ expects: "a number", fix: "write a number that is not below zero", fits: isAmount });

export const flag = shapeOf({
  expects: "true or false",
  fix: "write true or false, without quotes",
  fits: (value): value is boolean => typeof value === "boolean",
});

export const textLike = (expects: string, fix: string, pattern: RegExp): Shape<string> =>
  shapeOf({ expects, fix, fits: (value): value is string => isText(value) && pattern.test(value) });

export const oneOf = <const Name extends string>(...names: readonly Name[]): Shape<Name> =>
  shapeOf({
    expects: `one of ${names.join(", ")}`,
    fix: "write one of these words",
    fits: (value): value is Name => names.some((name) => name === value),
  });

export const listOf = <Item>(item: Shape<Item>): Shape<readonly Item[]> =>
  shapeOf(
    { expects: "a list", fix: "write each entry on its own line, with a hyphen in front of it", fits: isList },
    (value, at, refuse) => {
      for (const [index, entry] of value.entries()) item.refuseIn(entry, `${at}[${index}]`, refuse);
    },
  );

/** Refuses each entry that repeats the text an earlier one holds under the key. */
export const distinctBy = <Item>(key: string, list: Shape<readonly Item[]>): Shape<readonly Item[]> => ({
  ...list,
  refuseIn: (value, at, refuse) => {
    list.refuseIn(value, at, refuse);
    if (!isList(value)) return;

    const seen = new Set<string>();
    for (const [index, entry] of value.entries()) {
      const held = isFields(entry) ? entry[key] : undefined;
      if (!isText(held)) continue;
      const place = `${at}[${index}].${key}`;
      if (seen.has(held)) refuse(`"${place}" repeats "${held}"`, `give each entry a ${key} of its own`, place);
      seen.add(held);
    }
  },
});

export const mapOf = <Item>(item: Shape<Item>): Shape<Readonly<Record<string, Item>>> =>
  shapeOf(
    { expects: "a list of names with a value", fix: "write each one as a name, a colon and its value", fits: isFields },
    (value, at, refuse) => {
      for (const [key, entry] of Object.entries(value)) item.refuseIn(entry, keyIn(at, key), refuse);
    },
  );

export const either = <One, Other>(one: Shape<One>, other: Shape<Other>): Shape<One | Other> => ({
  expects: `${one.expects} or ${other.expects}`,
  fits: (value) => one.fits(value) || other.fits(value),
  refuseIn: (value, at, refuse) => (one.fits(value) ? one : other).refuseIn(value, at, refuse),
});

export interface Keys<Needed extends Shapes, Extra extends Shapes> {
  readonly named: string;
  readonly needed: Needed;
  readonly extra: Extra;
  /** What to do with a key that has its place in another file. */
  readonly elsewhere?: Readonly<Record<string, string>>;
}

export const fields = <const Needed extends Shapes, const Extra extends Shapes>({
  named,
  needed,
  extra,
  elsewhere = {},
}: Keys<Needed, Extra>): Shape<HeldBy<Needed, Extra>> => {
  const shapes = new Map<string, Shape<unknown>>(Object.entries({ ...needed, ...extra }));
  const moved = new Map(Object.entries(elsewhere));
  const known = [...shapes.keys()].join(", ");

  const refuseMissing = (value: Fields, at: string, refuse: Refuse): void => {
    for (const [key, { expects }] of Object.entries(needed)) {
      const place = keyIn(at, key);
      if (!Object.hasOwn(value, key)) refuse(`"${place}" is missing`, `add the key with ${expects}`, place);
    }
  };

  return shapeOf({ expects: named, fix: `write it with the keys ${known}`, fits: isFields }, (value, at, refuse) => {
    refuseMissing(value, at, refuse);
    for (const [key, held] of Object.entries(value)) {
      const shape = shapes.get(key);
      const place = keyIn(at, key);
      if (shape !== undefined) shape.refuseIn(held, place, refuse);
      else refuse(`"${place}" is not a key of ${named}`, moved.get(key) ?? `use only ${known}`, place);
    }
  });
};

export const chosenBy = <const Variants extends Shapes>(
  key: string,
  variants: Variants,
): Shape<Held<Variants[keyof Variants]>> => {
  const shapes = new Map<string, Shape<unknown>>(Object.entries(variants));
  const known = [...shapes.keys()].join(", ");

  return shapeOf(
    { expects: `a mapping with the key ${key}`, fix: `set ${key} to one of ${known}`, fits: isFields },
    (value, at, refuse) => {
      const shape = shapes.get(String(value[key]));
      const place = keyIn(at, key);
      if (shape !== undefined) shape.refuseIn(value, at, refuse);
      else refuse(`"${place}" is not one of ${known}`, `set ${key} to one of these names`, place);
    },
  );
};
