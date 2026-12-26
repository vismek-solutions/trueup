import { writeFileSync } from "node:fs";

const mode = process.argv[2];

if (process.argv.includes("--print-config")) {
  if (mode === "config-silent") process.exit(0);
  if (mode === "config-no-rules") {
    process.stdout.write(JSON.stringify({ plugins: ["oxc"] }));
    process.exit(0);
  }

  const rules = {
    "max-params": ["deny", [{ max: 3 }]],
    "typescript/no-explicit-any": "warn",
    "oxc/bad-shape": mode === "rule-off" ? "allow" : "deny",
  };
  process.stdout.write(JSON.stringify({ rules }));
  process.exit(0);
}

if (mode === "silent") process.exit(0);
if (mode === "repairs" && process.argv.slice(3).join(" ") === "--fix --format json .") {
  writeFileSync("page.ts", "repaired\n");
}

if (mode === "not-json") {
  process.stdout.write("this is not json\n");
  process.exit(1);
}

const emit = (body) => {
  process.stdout.write(JSON.stringify(body));
  process.exit(1);
};

if (mode === "no-diagnostics-key") emit({ number_of_files: 2 });
if (mode === "no-count") emit({ diagnostics: [] });
if (mode === "no-files") emit({ diagnostics: [], number_of_files: 0 });

if (mode === "report-args") {
  emit({
    diagnostics: [
      {
        message: process.argv.slice(3).join(" "),
        code: "oxc(args)",
        severity: "error",
        filename: "src/engine/runner.ts",
        labels: [{ span: { offset: 41, length: 5, line: 3, column: 14 } }],
      },
    ],
    number_of_files: 2,
  });
}

if (mode === "odd-diagnostics") {
  const at = "src/engine/runner.ts";
  emit({
    diagnostics: [
      "a bare string",
      { message: "no code says what this is", severity: "error", filename: at, labels: [] },
      { code: "oxc(no-message)", severity: "error", filename: at, labels: [] },
      { code: "oxc(no-labels)", message: "oxlint pointed at no span", severity: "error", filename: at },
      { code: "oxc(empty-labels)", message: "oxlint sent an empty label list", severity: "error", filename: at, labels: [] },
      { code: "oxc(label-no-span)", message: "oxlint sent a label with no span", severity: "error", filename: at, labels: [{}] },
    ],
    number_of_files: 2,
  });
}

const diagnostic = (code, message, extra) => ({
  message,
  code,
  severity: "error",
  filename: "src/engine/runner.ts",
  labels: [{ span: { offset: 41, length: 5, line: 3, column: 14 } }],
  ...extra,
});

emit({
  diagnostics: [
    diagnostic("eslint(max-params)", "Arrow function has too many parameters (5). Maximum allowed is 3."),
    diagnostic("typescript(no-explicit-any)", "Unexpected any.", {
      severity: "warning",
      help: "Name the type,\n  or use unknown.",
      url: "https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-explicit-any.html",
    }),
    diagnostic("oxc/bad-shape", "A code with no scope parentheses."),
  ],
  number_of_files: 2,
});
