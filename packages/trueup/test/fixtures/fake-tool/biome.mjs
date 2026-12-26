import { writeFileSync } from "node:fs";
import { join } from "node:path";

const mode = process.argv[2];

if (mode === "silent") process.exit(0);

const REPAIR = "--write --reporter=json --max-diagnostics=10000 .";
if (mode === "repairs" && process.argv.slice(3).join(" ") === REPAIR) writeFileSync("page.ts", "repaired\n");

if (mode === "not-json") {
  process.stdout.write("this is not json\n");
  process.exit(1);
}

if (mode === "killed") {
  process.kill(process.pid, "SIGKILL");
}

if (mode === "whitespace") {
  process.stdout.write("   \n\n");
  process.exit(1);
}

if (mode === "stderr-only") {
  process.stderr.write("biome could not start\n");
  process.exit(2);
}

if (mode === "null-json") {
  process.stdout.write("null");
  process.exit(1);
}

if (mode === "no-summary") {
  process.stdout.write(JSON.stringify({ diagnostics: [], command: "lint" }));
  process.exit(1);
}

const path = join(process.cwd(), "src/engine/runner.ts");
const at = (line, column) => ({ path, start: { line, column }, end: { line, column } });

const summary = (extra) => ({ changed: 0, unchanged: 2, diagnosticsNotPrinted: 0, ...extra });

const emit = (body) => {
  process.stderr.write("The `json` reporter is experimental and may change in patch releases.\n");
  process.stdout.write(JSON.stringify(body));
  process.exit(1);
};

if (mode === "no-files") {
  process.stderr.write("No files were processed in the specified paths.\n");
  emit({ summary: summary({ unchanged: 0 }), diagnostics: [], command: "lint" });
}

if (mode === "withheld") {
  emit({ summary: summary({ diagnosticsNotPrinted: 3 }), diagnostics: [], command: "lint" });
}

if (mode === "half-summary") {
  emit({ summary: { unchanged: 2, diagnosticsNotPrinted: 0 }, diagnostics: [], command: "lint" });
}

if (mode === "churn") {
  emit({
    summary: summary({ changed: 2, unchanged: 2 }),
    diagnostics: [
      { severity: "error", message: "Using == may be unsafe.", category: "lint/suspicious/noDoubleEquals", location: at(3, 14), advices: [] },
    ],
    command: "lint",
  });
}

if (mode === "no-unchanged") {
  emit({ summary: { changed: 1, diagnosticsNotPrinted: 0 }, diagnostics: [], command: "lint" });
}

if (mode === "unlocated-lint") {
  emit({
    summary: summary({}),
    diagnostics: [
      { severity: "error", message: "about no file in particular", category: "lint/style/useConst", advices: [] },
    ],
    command: "lint",
  });
}

if (mode === "unpositioned-lint") {
  emit({
    summary: summary({}),
    diagnostics: [
      { severity: "error", message: "about the whole file", category: "lint/style/useConst", location: { path }, advices: [] },
    ],
    command: "lint",
  });
}

// biome has spelt location.path both as a bare string and as an object across releases
if (mode === "unnamed-position") {
  emit({
    summary: summary({}),
    diagnostics: [
      { severity: "error", message: "at a line in a file it did not name", category: "lint/style/useConst", location: { path: { file: "src/engine/runner.ts" }, start: { line: 3, column: 14 }, end: { line: 3, column: 14 } }, advices: [] },
    ],
    command: "lint",
  });
}

if (mode === "not-a-diagnostic") {
  emit({ summary: summary({}), diagnostics: ["a bare string"], command: "lint" });
}

if (mode === "no-category") {
  emit({
    summary: summary({}),
    diagnostics: [{ severity: "error", message: "nothing says what this is", location: at(3, 14), advices: [] }],
    command: "lint",
  });
}

if (mode === "unlocated-parse-error") {
  emit({
    summary: summary({ unchanged: 1 }),
    diagnostics: [
      { severity: "error", message: "Expected an identifier.", category: "parse", advices: [] },
    ],
    command: "lint",
  });
}

if (mode === "long-message") {
  emit({
    summary: summary({}),
    diagnostics: [
      { severity: "error", message: "a".repeat(301), category: "lint/style/useConst", location: at(1, 10), advices: [] },
    ],
    command: "lint",
  });
}

if (mode === "longest-message") {
  emit({
    summary: summary({}),
    diagnostics: [
      { severity: "error", message: "a".repeat(300), category: "lint/style/useConst", location: at(1, 10), advices: [] },
    ],
    command: "lint",
  });
}

if (mode === "banner-message") {
  emit({
    summary: summary({}),
    diagnostics: [
      { severity: "error", message: "  headline  \n\n\n  detail  ", category: "lint/style/useConst", location: at(1, 10), advices: [] },
    ],
    command: "lint",
  });
}

if (mode === "shapeless-message") {
  emit({
    summary: summary({}),
    diagnostics: [
      { severity: "error", message: { text: "not a string" }, category: "lint/style/useConst", location: at(1, 10), advices: [] },
    ],
    command: "lint",
  });
}

if (mode === "terse") {
  emit({
    summary: summary({}),
    diagnostics: [
      { severity: "error", message: "", category: "lint/style/useConst", location: at(1, 10), advices: [] },
    ],
    command: "lint",
  });
}

if (mode === "parse-error") {
  emit({
    summary: summary({ unchanged: 1 }),
    diagnostics: [
      { severity: "error", message: "Expected an identifier but instead found the end of the file.", category: "parse", location: at(1, 1), advices: [] },
    ],
    command: "lint",
  });
}

if (mode === "internal-error") {
  emit({
    summary: summary({ unchanged: 1 }),
    diagnostics: [
      { severity: "error", message: "No such file or directory (os error 2)", category: "internalError/io", location: at(0, 0), advices: [] },
    ],
    command: "lint",
  });
}

if (mode === "report-args") {
  emit({
    summary: summary({}),
    diagnostics: [
      { severity: "error", message: process.argv.slice(3).join(" "), category: "lint/args", location: at(3, 14), advices: [] },
    ],
    command: "lint",
  });
}

if (mode === "edge-positions") {
  const gone = join(process.cwd(), "src/engine/gone.ts");
  emit({
    summary: summary({}),
    diagnostics: [
      { severity: "error", message: "before the first line", category: "lint/style/useConst", location: at(0, 1), advices: [] },
      { severity: "error", message: "in a file that is not there", category: "lint/style/useConst", location: { path: gone, start: { line: 1, column: 1 }, end: { line: 1, column: 1 } }, advices: [] },
      { severity: "error", message: "past the last line", category: "lint/style/useConst", location: at(40, 1), advices: [] },
    ],
    command: "lint",
  });
}

if (mode === "relative-paths") {
  emit({
    summary: summary({}),
    diagnostics: [
      {
        severity: "error",
        message: "Using == may be unsafe if you are relying on type coercion.",
        category: "lint/suspicious/noDoubleEquals",
        location: { path: "src/engine/runner.ts", start: { line: 3, column: 14 }, end: { line: 3, column: 14 } },
        advices: [],
      },
    ],
    command: "lint",
  });
}

if (mode === "beyond-lint") {
  emit({
    summary: summary({}),
    diagnostics: [
      { severity: "error", message: "The imports and exports are not sorted.", category: "assist/source/organizeImports", location: at(1, 1), advices: [] },
      { severity: "error", message: "Duplicate private class member.", category: "syntax/correctness/noDuplicatePrivateClassMembers", location: at(1, 1), advices: [] },
    ],
    command: "check",
  });
}

if (mode === "bad-severity") {
  emit({
    summary: summary({}),
    diagnostics: [
      { severity: "catastrophe", message: "something new", category: "lint/style/useConst", location: at(3, 14), advices: [] },
    ],
    command: "lint",
  });
}

emit({
  summary: summary({}),
  diagnostics: [
    { severity: "error", message: "Using == may be unsafe if you are relying on type coercion.", category: "lint/suspicious/noDoubleEquals", location: at(3, 14), advices: [] },
    { severity: "warning", message: "This let declares a variable that is only assigned once.", category: "lint/style/useConst", location: at(1, 10), advices: [] },
    { severity: "info", message: "The configuration schema version does not match the CLI version.", category: "deserialize", location: { path: join(process.cwd(), "biome.json"), start: { line: 0, column: 0 }, end: { line: 0, column: 0 } }, advices: [] },
  ],
  command: "lint",
});
