---
name: release
description: Releases the three trueup packages, from the version commit to the approval on npm and the release page on GitHub. Use when the owner names a version to release, or asks what is left of a release.
---

# Release the packages

A release puts `trueup-schema`, `trueup` and `trueup-intents` on npm under one version number and one tag. The other two need `trueup-schema` in exactly that version, so all three go out together. It starts when the owner names the version.

That word covers every step below except the approval on npm, which only the owner can give. When a check is red, stop and ask.

The commands use 0.17.0 as the new version.

## 1. Write the release commit

Start a branch from a fresh `main`:

```sh
git switch -c release-0.17.0 main
```

- Set the version in `packages/schema/package.json`, `packages/trueup/package.json` and `packages/intents/package.json`.
- Rename the heading "Unreleased" in `packages/trueup/CHANGELOG.md` to the version.
- Commit the four files as "Release 0.17.0". This is the last commit before the tag, so a late fix goes in first.

## 2. Try the packages

```sh
pnpm run check
pnpm test
pnpm typecheck
```

Then try the packages themselves. The tests run from the source, so only this step shows what a user gets. Write a file outside the repository that tries each changelog line a user would notice:

```js
export default ({ trial, rulebook }) => {
  const notes = trial("notes", {
    "trueup.config.ts": rulebook({ zones: [{ name: "app", patterns: ["src/**"] }], boundaries: [] }),
    "notes/old.ts": "export const old = 1;\n",
  });
  notes.printRun("a file in no zone", "--next");
};
```

A trial is a small project of its own. The helpers in `scripts/support/trial.mjs` can also ask the guard about an edit, run the tests and commit.

```sh
pnpm run release:try packed /tmp/lines-0.17.0.mjs
```

The command installs the packages in a fresh project and runs them there. Then it prints the answer of each trial. Nothing compares those answers, so read each one beside its changelog line.

## 3. Merge and tag

Open a pull request named "Release 0.17.0" and wait until every check is green. Merge it with a merge commit, and only at the commit you tried:

```sh
gh pr merge release-0.17.0 --merge --match-head-commit "$(git rev-parse release-0.17.0)"
```

The tag goes on that merge commit, with no letter in front of the number:

```sh
git fetch origin main:main
git switch main
git tag 0.17.0
git push origin refs/tags/0.17.0
```

## 4. Hand over the approval

The tag starts the `build` workflow. Its job `stage` puts the three packages on npm, where they wait for a person. When the run is green, ask the owner to run this in a terminal of their own:

```sh
pnpm run release
```

It prints one approve command for each package. The one for `trueup-schema` comes first and has to run first, because nobody can install the other two before it is on npm.

npm checks a new version for some minutes first, and until then the output says that it cannot be approved yet.

When only one package failed, repeat only the failed job. npm refuses to stage a version that already waits, so a full repeat fails for the others.

```sh
gh run rerun 51975059759 --failed
```

## 5. Publish the release page

Wait until the owner says that all three packages are approved. A page that comes earlier announces a version nobody can install. Then try what npm serves, with the same file:

```sh
pnpm run release:try npm /tmp/lines-0.17.0.mjs
```

Write the notes to a file outside the repository and create the page:

```sh
gh release create 0.17.0 --verify-tag --latest --title 0.17.0 --notes-file /tmp/notes.md
```

The notes hold four things:

- what is new, in a few short points
- what can fail after the update, and what to do then
- a link to the changelog at the tag
- the install commands of `trueup` and `trueup-intents`, which bring `trueup-schema` along
