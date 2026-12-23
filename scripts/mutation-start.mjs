import { downloadFromLastMergedRun } from "./last-merged-run.mjs";

const [name, folder] = process.argv.slice(2);

if (folder === undefined) {
  process.stderr.write("name the saved results and the folder they go to\n");
  process.exit(1);
}

if (!downloadFromLastMergedRun(["--name", name], folder)) {
  process.stdout.write("no earlier results fit, so this run starts from nothing\n");
}
