# Changelog

## Unreleased

### Added

- `trueup intents check --fail-unsorted` fails when a test names neither a claim nor its feature, and lists the titles of such tests. It also fails for a test file that did not load. Before, the command only counted these tests, so a new one without a mark went unnoticed.

## 0.27.0

### Added

- A package can open another package to some of its own zones only. An entry under `allow` then holds `package` and `for`, and the zones it leaves out may not import from it. Before, every entry opened the other package to all zones. A plain name still does. Older versions refuse a config with the new form, so update trueup everywhere first.
- A zone takes a `description` that says what belongs in it. `trueup activate` and `trueup explain` show it, so an agent knows what a zone is for, also while the zone is empty. Older versions refuse a `trueup.yaml` that holds the key, so update trueup everywhere first.
- `trueup --prune-baseline` removes the baseline entries nothing reports any more. It never accepts a finding, so an agent can run it while it works. Before, only `--update-baseline` removed them, and it also accepted every new violation.

### Changed

- The guard shows no message after a shell command that only took entries out of the baseline, such as `trueup --prune-baseline`. Before, it named the baseline after every change. It still names one that gained or changed an entry, or that was deleted.
- When the baseline holds old entries, `--dots` and `--next` name the command that removes them. The full report and the block for your agent's memory file name it too. Before, the short reports printed only a number.

## 0.26.0

### Changed

- The advice of `every-api-zone-is-exported` and the guide on monorepos say where a helper goes that an inner file and the api zone both use: into the inner zone. Before, they left this out, and a layout made by the advice could end in `no-zones-form-a-cycle`.
- The advice of `no-file-serves-two-readerships` and the guide on placement name one more way out. When both groups draw or decide the same thing, they become one export that takes the difference as a value. Before, the advice led to a second file or to moving code into its caller.
- When the guard refuses an edit of shared code that has one reader so far, it names the next step. Write the other file that will use it, then repeat the edit. It does the same for a file with two audiences. The guide on the guard now starts with the order that is not refused. Before, an agent could move the code away and later move it back.

### Fixed

- The reader and the schema of `@vismek-solutions/trueup-schema` refuse the config of a package that sets `doorsFromExports` beside an api zone of its own. Before, they called such a file valid, and trueup then stopped. The message in trueup now also names the line.
- A bracket or a quote that is never closed is reported at the line where it opens, in a `trueup.yaml` and in an intent file. The advice says how to close it. Before, the message named the line where the reader stopped, which could be the end of the file.

## 0.25.0

### Changed

- The guides show every setting as YAML, the form that `trueup init` writes, and `trueup docs` prints the same pages. Before, most examples stood in TypeScript, and one pasted into a `trueup.yaml` did not work. The page on rules of your own keeps a section for a `trueup.config.ts`.
- The advice of `every-api-zone-is-exported` says what to do with a file that only its own package reads: give it a zone without the api role, listed before the api zone. Before, it only asked you to make the zone and `package.json` agree, and an export line for such a file opened it to everyone.
- The advice for a file in no zone, the advice of `every-api-zone-is-exported` and the message about a missing config speak of `trueup.yaml` first. Before, they led with the TypeScript form, although `trueup init` writes the YAML one.
- The schemas for `trueup.yaml` explain every key, so an editor shows what a setting does while you type it. Before, only the keys at the top level had an explanation. The guide on configuration shows how to connect an editor.
- A mistake in a `trueup.yaml` or in an intent file is reported with its line, as in `trueup.yaml:12`. Before, the message named only the file and the key, and you had to count the entries of a list yourself. The JSON answers of `trueup intents` and the problems of `@vismek-solutions/trueup-schema` hold the number under `line`.

### Fixed

- `trueup intents check` refuses a goal, an about text, a path or a claim that holds a NUL character or half of an emoji. Such a code stands for no character, and many programs cannot store it. Before, the text was accepted without a word. An intent file that has one fails after the update, and the message names the key.
- The guide on zones shows how to leave files out of a zone by their name, such as tests beside the code.
- `trueup migrate` moves the packages that still have an old config when the others already use a `trueup.yaml`. Before, one `trueup.yaml` anywhere in the project stopped it, and you had to write the last files by hand. It still stops when a `trueup.yaml` stands beside an old config, because that move is not finished.
- The schema for `trueup.yaml` describes `testInternals`, `colocation` and `assets` correctly. Before, it said that `testInternals` refuses an export that only tests read, which is the work of `colocation`. It also said that `assets` belong to a zone, and they need none.
- The guide on linters says what the modes of fallow's clone detector find. Before, it said that `weak` ignores names. It ignores only the text inside strings, and `semantic` is the mode that finds a renamed copy.
- The sandbox example in the guide on protection also names `trueup.config.*`. Before, a shell command could create a `trueup.config.ts` beside your `trueup.yaml`, and the new file replaced your rules. If you copied the example, add the two new lines to your `.claude/settings.json`.

## 0.24.0

### Changed

- `trueup init` writes a `trueup.yaml`, in the main folder and in each package of a workspace. Before, it wrote a `trueup.config.ts`. A config you already have stays as it is and keeps working, and a new package may use YAML beside a main config in TypeScript.
- A linter path in a `trueup.yaml` can no longer start with a hyphen, because the linter reads it as an option. The run stops and asks you to write `./-old` instead. A config in TypeScript works as before.
- The guard asks you before an agent changes a file that one of your own rules imports by its path, directly or through another file. The same holds for the files that a `trueup.config.ts` imports, so a rule in a file of its own is held there too. Before, an agent could empty a rule in such a file and nobody was asked. In a permission mode that asks nothing, the edit is refused. To open a file, name it under `except` in the `protect` setting.
- A `trueup.yaml` can no longer name a rule file outside your project. The run stops and names the path, and nothing there runs. Before, a path such as `../rule.js` could run any file on the machine. A rule from an installed package works as before, and a package of a monorepo may still name a rule in the main folder.
- The config of a package can no longer give two zones the same name. The run stops and names the zone, as it already did for the main config. Before, both counted as one zone. When one of them had the api role, other packages could import the files of both, and the check stayed green. The same holds for a zone called api beside `doorsFromExports`.

### Fixed

- A YAML file with thousands of keys is read in less than a second. Before, 100,000 characters could take 17 seconds, because each key was compared with every earlier one. This holds for a `trueup.yaml` and for an intent file.
- A key such as `constructor` in a `trueup.yaml` is refused with advice, like every other unknown key. Before, the advice was a piece of internal code.
- The reader in `@vismek-solutions/trueup-schema` refuses a config in which two zones have the same name, and says which entry repeats it. Before, it called such a file valid, and trueup then stopped.
- The guide "Move to trueup.yaml" asks you to install the new version in every checkout. A trueup older than 0.23.0 does not protect the new file.
- `trueup migrate` speaks of calculated values only when your old config has some, and names their lines. It names a rule file only when no zone holds it. With nothing to note, it leaves out the list of things to do before you delete the old files. Before, both notes came every time.
- When `trueup migrate` asks you to move a rule to a file of its own, it also says that the file needs a zone and a place in your `tsconfig.json`. Before, the check failed on the new file after the switch.
- When a boundary of a package names a zone of another package, the advice points at `allow` in that package's config. Before, it only asked you to correct the name, and no name could have worked there.

## 0.23.0

### Added

- The config can be a `trueup.yaml`, with the same keys and shapes as `trueup.config.ts`. A package of a monorepo can have one too. No code runs in the file, and its first line gives the number of the format, so a newer trueup can still read it. Before, the config had to be a TypeScript or JavaScript file. That file keeps working, and it is the one that counts when both are in one folder. The guide on configuration shows the new file.
- A `trueup.yaml` names each rule of your own by its path under `rules`. That is a file of your repository or a rule from an installed package. The guard asks you before an agent changes such a file of your repository.
- `trueup migrate` writes a `trueup.yaml` beside your `trueup.config.ts`, and one beside the config of each package. It compares the new settings with the old ones first. When YAML cannot hold something, it writes nothing and says what to change. Your old files stay as they are, and they count until you delete them. The new guide "Move to trueup.yaml" goes through the steps.
- `rulePackages` in a `trueup.yaml` names the version of each package of rules that your project agreed on. The claim `every-rule-package-has-the-agreed-version` fails when another one is installed, and names both. The key only compares, so npm still installs the package.
- An intent file can give the number of its format under the key `format`, which is 1. A file without the key is read as format 1, so your files stay as they are. When a file names a newer format, `trueup intents` asks you to update trueup. Before, the key was refused as unknown.
- Your editor can suggest the keys of an intent file and mark mistakes while you type. A JSON Schema now describes the format, and the guide on intents shows the comment that connects the two.

### Fixed

- An intent file with an unquoted pattern such as `**/*.ts` is refused with a message that asks for quotes. YAML reads the star as a sign of its own, and the reader crashed on it before.

## 0.22.0

### Added

- `trueup intents` tells the tests of a promise apart from technical tests. Put `[checkout/technical]` in the title of a test that checks only how the feature is built. The commands `show` and `check` count these tests under their feature, with how many passed, and `trueup intents show --technical` lists their titles. A technical test never fails the command. The word is reserved now, so a claim with the id `technical` is refused.
- `trueup intents check` says how many tests are not sorted, because they name no claim and no feature. The flag `--unsorted` lists their titles. Such a test may check something your application does and nobody promised. Before, the command showed a promise without a test, but never a test without a promise.
- The JSON answer of `trueup intents check` holds the technical tests of each intent under `technical`. The tests that are not sorted stand under `tests`. The list `notLoaded` beside them names each test file that did not load, because its tests are in no list. The printed answer names these files too.
- `trueup intents compare` shows each new line that names an old promise or marks a technical test. An unrelated test can carry the name of a promise, and then the promise looks better proven than it is. Before, the comparison spoke only when fewer tests named a promise. The notes do not change the exit code. The JSON answer names the file and the line under `newTests`, without the code, and its format is still version 1.
- `trueup intents compare` says when a promise got a new sentence and no test file that names it changed. The old test still passes then, so `trueup intents check` calls the new sentence proven. Before, the comparison showed both sentences and said nothing about the test. The JSON answer holds the same as `testsUnchanged`, and its format is still version 1.

### Fixed

- `trueup --dots` names each claim that warns, in one line, and `trueup --next` shows the warning with its advice once nothing fails. Both only counted it before. An agent that uses these short reports never read, for example, that its change nears the review budget. The problems recorded in your baseline still come last in `trueup --next`, and `trueup --dots` still only counts them.
- The guard asks you about a replacement by Serena also when its pattern means something else in Python than in JavaScript. Serena reads the pattern as Python, and the guard tested it as JavaScript. So a pattern such as `[]}]` could change your rulebook without a question.
- After a replacement by Serena across many files, the guard compares the protected files with how they were before it. You and the agent hear about a change that nobody asked you about. Before, the guard said nothing when the call named a folder or no path at all.
- `trueup explain` says that a rename still fits in a directory that is at its size limit. It counted the new name beside the old one, so it called the directory too full and asked for a subdirectory. The full check has no objection to such a rename, because the number of files stays the same. An agent that trusted the answer split a directory for no reason.
- The guide on zones says that the colocation check does not count a zone with a role as a reader, also beside another reader. The old sentence could be read as if such a zone still counted as the second one. The check itself has not changed.

## 0.21.0

### Added

- `trueup explain` checks a place you have in mind for a new file. Name the path before `--read-by` and `--needs`, and the answer lists what the claims about its imports and its place would report there. Before, a path beside those flags was refused. An agent then learned only from the guard, in the middle of its work, that the file belongs next to its only reader. The guide on zones shows an example.
- A run on a monorepo names the packages whose imports no rule can judge. That happens when the exports of a package name build output, such as a file in dist, because trueup does not read those files. Before, the run counted such an import as external and said nothing, so a package looked held apart when it was not. The new line is a notice and does not change the exit code. The guide on monorepos shows the entry in `tsconfig.json` that brings the import back under the rules.
- `trueup intents` names both versions when `trueup` and `trueup-intents` are not the same one. The answer comes from `trueup-intents`, so with an older copy of it an option from the guides can be refused, and a fix from this changelog can be missing. Nothing said so before. The notice goes to the error output, so a JSON answer stays as it was, and the exit code does too.

### Changed

- The guide on the guard says that the check for a file serving two audiences can wait for the full check through `deferAtWrite`. In work over several files, the guard can refuse a shared file before the file that reads both halves exists. The guide left this check out, so an agent did not learn that it can write that file first, or that you can let the check wait.
- The advice for a file in no zone names `ignoreDirectories`, the setting that leaves out a folder that is not part of the project. A run also reads folders that git ignores, so a folder of private notes with old scripts in it can turn the check red. The advice only offered to move the files or to give them a zone. The guide on zones shows the setting, and how to keep the default list in it.
- The advice of `trueup intents check` no longer sends you to the wrong place. For a claim name in a comment or in a Playwright test it only asked to run that file, and now it also offers to take the name out. For a failed test it told you to correct the code, although the test itself can be empty. It now points to the error that Vitest prints. The guide says where a name counts, and where `requireAssertions` must stand in a workspace.
- The guide on the review budget shows how an agent hears about the size of its change after each edit. The guard could do that already, but it needs a longer matcher under `PostToolUse`, and no guide said so. An agent set up by the guide heard about the size only from the full check, when the work was done.
- The review budget gives its own advice for a change that only nears the limit. It asks to finish the step at hand and to land it before the next one. Before, it said that the change is too large to review, so an agent could split work that still fits.
- `trueup intents compare` says that a name put together from parts is not counted when it finds no test for a new claim. A title that `test.each` fills in passes in `trueup intents check`, which reads the titles of the finished run. The comparison reads the code, so it found no test for the same claim and did not say why. The guide on intents now asks to write the whole name out.
- The advice for a file that does not parse says to send both halves of a change as one edit. The guard judges a file as it would be after the edit, so it refuses a first half that leaves a bracket open. The advice spoke only of a syntax error to fix, and an agent had to find out by itself how to go on. The guide on the guard says it too.

### Fixed

- `trueup intents` no longer counts an empty test as a pass when its file switches `requireAssertions` off. The reporter read that setting from the Vitest config alone, so one call to `vi.setConfig` in a test file could hide a test that checks nothing. Now it notes for each test whether the setting was on, with a small setup file that it adds to the run. A test without the setting counts as not run, also when it does call `expect`. Run your tests again after the update, because a results file from an older version is refused.
- The guard tells the agent after an edit when the change is over a review budget whose severity is error. Before, it spoke while the change was nearing the budget and went silent once it was over, so the agent heard about it only from the full check. The edit still goes through, because an edit that makes the change smaller must be possible too.
- `trueup explain` no longer offers a new file a folder that another check refuses afterwards. With `--needs` and `--read-by` it asked only your boundaries and the colocation check, and not, for example, the rule that keeps sibling folders apart. An agent could put the file where the answer said, and the guard refused it there. Now each folder goes through the same checks as a place you name yourself. The list of refused zones is called `reported` instead of `reported-by-colocation`, and it names the check.
- `trueup explain` takes a file that is not written yet in `--read-by` and `--needs`. It answered that no zone covers the file, although its path falls into one. So you could not ask about two new files that belong together.
- The duplication check no longer names a zone for the shared copy that another check refuses afterwards. It asked only your boundaries and the colocation check. So it could name a zone that the rule for sibling directories keeps out of reach, or one that closes a cycle between zones. An agent that followed the finding got the next error. Now such a zone is left out, and when none remains the finding names the check that stands in the way.
- `trueup explain` and the duplication check judge a zone without files by the folder that its pattern names. They knew such a zone only by its name, so the rule for sibling directories could not object. An agent that had declared a new zone inside such a group was sent there, and the guard refused the first file. `trueup explain` now also prints the folder of that zone.

## 0.20.0

### Added

- A plain call to `require` is read as an edge onto the whole module, as an awaited import is. It made no edge before. So a project that loads its own files this way got an ok from every boundary, and an agent could get around a refused import with it. Such a project can see new findings after the update. A call that leads nowhere is left out and not reported, because a package that may be missing is loaded this way.

### Changed

- The colocation check no longer reports a value that a `shared` zone reads itself. When one feature read it too, the finding asked to move the value into that feature, where the shared zone could not reach it. An agent then wrote the helper a second time. The same goes for a value that a neighbour in its own file needs, when that neighbour stays in the zone. In a zone without the mark the finding stays.
- The duplication check lets a test keep its expected value in a constant when the code holds the same value. The advice says to write that value out in the test, and the check then reported the test that did so. This goes for a value written out whole, such as a text or a list, with no call and no other name in it. Copies in two tests are still reported. If you accepted such a finding, your next run calls the entry stale, and `trueup --update-baseline` takes it out.
- The guard no longer repeats a finding that you accepted into the baseline and that names no file, such as a zone without files. It told the agent about each of them after every edit. An entry that is no longer needed is still named.
- The advice for a zone without files says what to do when the zone was planned and its code is still to come. A person accepts the finding into the baseline, and the run asks to drop the entry once the first file is there. Before, the advice only offered to fix the zone or remove it. The guide on zones shows the steps.
- `trueup intents compare` asks to show the goal of a new intent to the person who decides about the feature. It listed the goal like any new claim, so an agent could set one that nobody had agreed to, and nothing pointed at it. The new line is a hint, and the exit code and the JSON answer are the same as before.
- The guides are about a quarter shorter, on the site and in `trueup docs`. They repeated what a finding already says. Two long guides are now two pages each. How the rulebook is protected stands under `agents/protection`, and `trueup intents compare` is explained under `checks/promise-changes`.

### Fixed

- The guard asks you before Serena changes a protected file with any of the tools that the guide lists. It asked for `replace_content` alone. After the others the agent was only told to report the change to you, and a replacement across many files went unnoticed. The question names every protected file that such a replacement would change. To get it, copy the longer matcher for `PreToolUse` from the guide `agents/guard`, where the section "If you use Serena" shows it.

## 0.19.0

### Added

- The JSON answer of `trueup intents compare` holds what a script needs to show a promise to a person. Each promise comes with the number of tests that name it and the words it uses, and each word with its explanation at both commits. A changed Vitest settings file has an id for its old and its new content. Before, a script could not tell one edit of that file from a later one. The answer also names the release that wrote it. The format is still version 1, because every older field stays as it was.
- The guard tells the agent when an edit causes a finding in another file. That happens when a new import changes who reads a shared file. The edit still lands, and a note names the finding and says what to do next. Before, it landed in silence, and only the full check reported the finding. A check named in `deferAtWrite` causes no note.
- The guard also tells the agent when a new import closes a cycle between zones, or pulls one more zone into it. No single file holds that finding, so only the full check reported it. In the JSON report, the finding now lists its zones under `symbols` and the files whose imports form the cycle under `readers`.
- `trueup intents show` points at a typing mistake in the title of a test. The claim showed as having no test, and nothing said that a title held almost the same name. An agent then wrote a second test. The new note needs no test results and does not change the exit code.
- The JSON answer of `trueup intents compare` holds the differences also when a name or a sentence is too long. It held the problem alone, although the text answer showed both. The field `compared` is still false then, so a script that refuses such an answer keeps doing so.

### Changed

- The note of `trueup intents show` about missing test results says how to see them. It called that a fix, as if something were broken.
- `trueup intents compare` words the line under a changed settings file in a new way. It says that the file is not the same, and that Vitest can take its settings from it. Before, it said that the Vitest settings were not the same. That was wrong for a Vite config where only the port of the dev server had changed. Such a change is still an error, because the command compares the whole file.
- The advice of the colocation check says what to do when the reader that does not count is a test. Only the move is left then, and the test imports the value from its new place. The advice also offered to give the logic of that reader another home, which makes no sense for a test.
- The guard counts the files that import a new file already. It took every new file as one that nobody uses yet, so a finding about its readers came one step late, from the full check. The guard can now refuse a shared file while only one of its readers exists, or code that only its test imports. Write the other reader first, or let the check wait through `deferAtWrite`.

### Fixed

- The Vitest reporter of `trueup-intents` no longer stops your tests where git cannot read the project. In a copy without its repository, the whole run ended before the first test. The tests run now, and the reporter says that it recorded nothing. The old results file goes away, so `trueup intents check` still ends with an error.
- An error about invalid YAML in an intent file no longer ends with a stray colon.
- `trueup intents compare` says when no test names a new promise. A promise with a new name whose test kept the old one looked like a harmless rename. The command also passed over a typing mistake in the title of the test. The new line is a hint, and the exit code is the same as before.
- `trueup intents compare` reports a changed settings file once when git no longer tracks it and it is still on the disk. It printed the same change twice and counted two differences.

## 0.18.0

### Changed

- `trueup docs` takes several topics in one call, and prints their pages one after the other. It refused more than one and printed nothing, although `explain` takes several files. An agent that needed three guides had to ask three times. A topic no page covers is named at the end, below the pages it did find.
- `trueup intents show` says when it read no test results. Without them, every claim with a test shows as not run, even right after its test passed, and that looked like a fault. A note at the end names the reason and what to add. It also names a results file that is missing or cannot be used, which the command passed over in silence.
- `trueup intents compare` prints the lines that changed in a Vitest settings file. It named the file alone, so the person who decides had to find the change themselves. The JSON answer is the same as before.
- The guide says that the colocation and duplication checks can wait for the full check through `deferAtWrite`. Moving shared code is then possible in steps that leave the code working. It named only the two import checks, so an agent deleted the old code first and left the project broken in between.
- The guide shows how a pull request that changes your rules waits on GitHub until you approve it. It also says how to merge an agreed change of a promise on GitLab, where no one can merge past a red job.
- The advice of the colocation check names one more way out for a value that its own zone reads too. A zone of its own, which both readers may reach, closes the finding when the value needs nothing from the zone it leaves. When a move was not allowed, the advice only offered to work the value out inside the other reader, and that writes shared code twice.

### Fixed

- `explain` gives the true reason when any home for a new file would close a cycle. It named every zone you asked about, also one that has no part in the loop. When a zone both imports the file and is imported by it, the answer says so. If another zone imports it too, the advice is now to split the file along its readers.
- `explain` asks the colocation check itself which imports become findings once a value has moved. It counted the readers on its own, and missed a finding when another zone reads the import only as a type. It also warned when the check is switched off, and when separate directories read an import from a shared zone.
- `explain` says that a name has nowhere to land when no other zone counts as its reader. It said that more than one zone reads the name, which was wrong there.
- `explain` lists every import that moves along with an export. It left out a module that the code awaits, and one that a type names in place. An agent then moved the code and kept a path that no longer fits.
- The colocation check stays quiet about a value that awaits a module its only reader may not reach. It did so only for an import at the top of the file. For an awaited one it asked for a move that your boundaries refuse.
- `explain` no longer says that a type becomes a finding once the code that uses it moves. The colocation check never reports a type, so the warning spoke against a move that is fine.
- `trueup intents compare` names a word only when its own explanation changed, with both texts from `terms.yaml`. When an explanation stopped using another word, or started to, that other word was reported too, as if it had lost or gained its explanation. The JSON answer said the same.
- `trueup intents compare` ends with an error when the explanation of a word changes that only a goal uses. The goal read the same and meant something else, and the command found no difference.
- `trueup intents compare` shows the old and the new sentence of a promise that became too long. It printed the error about the length alone. The person who decides could not see that the promise also says something else now, or that others changed beside it.
- `explain` says when a directory is already full, for projects that limit the files of a directory. It named such a directory as the home of a new file. An agent put the file there, and the next check refused it. Now the answer names a subdirectory, or asks to move a file out first when the zone takes no subdirectory. The answer for a path you name says the same before you write the file.
- The advice of the colocation check says why a file nobody edited can be reported. A value that two zones use is fine. When a change takes one of the two away, the check reports the value in its own file. An agent that had never opened that file could take the finding for an old problem.
- The GitHub job in the guide for `trueup intents compare` compares with your main branch, and runs again when a pull request gets another target. The old one compared with the target of the pull request. When you moved a request to main, or built one on top of another, a changed promise could reach main behind a green result. If you copied the job, take the new one.
- `trueup intents compare` refuses a name that git knows more than once. Git takes a tag before a branch of the same name. A tag called `origin/main` on your own work therefore gave the answer that no promise differs. Delete that tag, or give the full name of the branch.
- `trueup intents compare` refuses to compare when your branch and the other commit share several starting points. Branches that were merged into each other can bring this about. The command took one of the starting points, so a promise that went back to an older wording could stay unseen. Merge the other commit into your branch first.
- `trueup intents compare` no longer ends with an error when a project adds its first claims and changes its Vitest settings in the same change. That is the usual first step, because the settings name the test reporter, so a new project began with a red build. Changed settings can only hurt a claim that was there before. As soon as there is one, they are reported as before.
- The guard works with every setting of your packages. When it refused an import past the door of another package, it left out the line that names the door, which the full check prints. After an edit over many files it counted a folder against the limit of the root, also when the package sets its own.

## 0.17.0

### Added

- `trueup intents compare` answers in JSON when you add the json flag, so a build or another tool can read the comparison. Each difference has a fixed kind, and every promise of both commits comes with it. Until now a script had to read the printed text. An answer that could not be made says so, and never looks like one without differences. The printed text and the exit codes are the same as before.

### Changed

- The guard tells an agent when a new file holds a copy of a declaration that stands in another file. It let such a file through without a word, because a move looks like a copy until the old one is gone. The agent learned of the copy from the full check, or from a refusal when it edited the new file again. Now it reads which copy to delete next. You see no notice, and with the check listed under `deferAtWrite` the agent gets none either.
- The advice for a declaration written twice covers two packages. It said to declare a zone that every copy may reach, and no zone inside either package can be that. Now it says to keep the copy in a third package, and to name that package under `allow` in both.
- What an agent reads at the start of a session says that your linters run in the full check only. It listed them without a word about that, so an agent took an edit that went through for one your linter had seen.
- `explain` lists your custom rules under `custom-rules`, the name they have at the start of a session. They stood under `also-runs`, which holds your linters there.
- The advice for an export only tests use says where a test helper goes when your tests stand beside the code. `trueup init` gives the tests zone patterns for test files alone, so a helper you added later had no place in it.
- `trueup docs` prints what the compact reading of the guide shows, and lists the closed sections under it by name. Each name prints its section. A page came out whole, so an agent read thousands of words to find one answer. The name of a claim now prints the section that explains it, and a word from the text lists the sections that hold it.
- `trueup intents` refuses a name of more than 100 characters in an intent file, and a goal or a promise of more than 1,000. There was no limit, and a promise should stay one readable sentence. If your project has a longer one, shorten it when you update, because the command ends with an error until then. `trueup intents compare` still shows the long sentence beside the new one, so the person who decides can read both.
- A finding of oxlint, biome or fallow says what to do next. oxlint's own hint and the page of the rule stand under it, and for the other two the command that explains the rule. The report only named the tool before, so you had to look up the rule yourself. A finding of eslint still names the tool alone, because eslint's report holds neither.
- The guard says when git switched to another branch while a shell command ran. It listed the protected files that differ without a word about the switch. Somebody who switched the branch in another window therefore looked like an agent that had changed the rules.
- The advice of the colocation check says when marking a zone as `shared` is right and when it is not. It offered the setting in one line and listed it as a wrong fix in another, so an agent read the advice as a no.

### Fixed

- The advice for a declaration written twice no longer sends a test to import the code it checks. A test can work out its expected value with a copy of that code. The advice was to keep one copy and import it, and then the test compared the code with itself. Now it says to write the finished value out in the test. The guard says the same when a new file holds such a copy.
- A declaration written twice is no longer sent to a zone where the colocation check reports it. The finding named every zone your boundaries allow. An agent moved the shared copy there, and the next check sent it on to its only reader. Now the finding leaves such a zone out. When none is left, it says whether a new zone helps, or that the code around the copy has to move first. A baseline that holds such a finding has to be recorded again.
- `explain` no longer offers a new file a home that the colocation check reports afterwards. With `--needs` and `--read-by` it went by your boundaries alone. An agent could put the file where the answer said, and the next check sent it somewhere else. Now such a zone stands in a list of its own, with the words of the finding. When every zone is ruled out that way, the answer says what to change first. A helper that only tests read is offered zones with the `tests` role alone.
- `explain` names the readers when no zone may be read by all of them. It printed a sentence with a gap in it when you gave `--read-by` alone.
- An import that leads to a file of your project is checked, even when a pattern under `externals` matches it. A wide pattern such as `@*` also matches a path alias of your own. The files behind that alias were left out of every rule, and the report said ok. A project with such a pattern can see new findings after the update.

## 0.16.0

### Added

- `protect` takes exceptions under `except`, so you can open single files to an agent. The only way used to be the decision allow, which opens the rulebooks and the baseline as well. Each report names the files you opened, and so does the context an agent reads at the start of a session.
- A rule you write yourself can ask `project.reaches()` for everything a file touches. It holds the imports, the re-exports and the imports that only run a file, and `form` says which of the three an entry is. `project.imports()` answers as before.
- `members` leaves out the packages that a pattern with an exclamation mark in front names, as pnpm does in its workspace file. `trueup init` copied such a line, and then wrote a rulebook into the package it should have left out and into the folder above it. The next check stopped on folders you had never listed. Now `init` writes no rulebook there, and names the package as code that still needs a zone.
- `memberNames` in the root rulebook gives a package a name of its own. A package is named after its folder, so two of them with one folder name stopped the check, and renaming a folder was the only way out. The message now names both folders and this setting.

### Changed

- The guide has a compact and an extended reading. Compact shows what you need first and keeps the special cases behind their headings, and a click opens one of them. Every page is shorter as well, and `trueup docs` still prints a page in full.
- The guard protects the hook settings of Claude Code without being told, at the root and in each package. An agent could remove the guard's own entry from .claude/settings.json, or stop every hook with one line in .claude/settings.local.json, unless `protect` named the files. After the update an agent asks you before it edits either file. In a mode that asks nobody, the edit is refused. Name the files under `except` to keep them open.
- A rulebook in a folder that the root does not name under `members` gets its own message. It was reported as a file in no zone, with the advice to move it under one. The report, the guard and `explain` now say to name the folder in the root rulebook first. A baseline that holds the old message for such a file has to be recorded again.
- A pattern under `protect` with an exclamation mark in front stops the check, and the message says what to write instead. The mark turns a pattern around, so such a line protected every file it did not name, and nothing said so. If your rulebook has one, move the pattern to `except` without the mark when you update. Until then the rulebook counts as unread, and no file is protected.
- The same mark stops the check in a zone and under `text`, when the pattern stands beside others. In a zone it looked like a way to leave a folder out, and it put every other file of the project into that zone. A file in no zone then counted as covered, and the report said ok. Under `text.files` and `text.strings` it read files you never listed. The message says how to leave a folder out instead.
- The lists of an `isolate` rule, the `except` list of the review budget and `assets` are held to the same. With the mark in the `except` list of an `isolate` rule, every directory counted as shared. One could then reach another, and the report said ok. The mark in the budget's list took every other file out of the count, so no change was too large. This also stops the check in the rulebook of a package.
- The colocation check leaves a value where it is when your boundaries forbid the move. It used to send a database query into the only feature that read it, and the boundary check then refused the query there. The guide shows how to say that a layer keeps its queries. A shared zone that a boundary closes off, such as the one of a database client, is left alone as well while only one file reads it. A baseline that holds such a finding has to be recorded again.
- The advice of the colocation check covers the code that a moved file still reads in its old zone. After a query had moved into its feature, as asked, the next check reported the database client that the query uses. Nothing had said so before the move. The advice now tells you when to take such code along, and when to give it a zone of its own.

### Fixed

- An entry of `include` that is no folder is refused by name, and the message says what an entry looks like. A typing mistake there, or a pattern such as `src/**`, ended the check with a stack trace. The guard then let every edit through without a word. Now it says that no edit is checked, and your protected files stay protected.
- A refusal of the guard names each finding that was in the file before the edit. Only an import that does not resolve was marked so. For every other finding an agent read that its own edit had broken the rule, and it looked for the cause in the wrong lines.
- A default import from a TypeScript file that assigns its export is no longer reported as missing. Such a file writes an equals sign after its export keyword, as older packages do. TypeScript accepts the import, so the project had an error it could not fix.
- The `maxFilesPerDirectory` of a package stops at a package that lies inside it. An inner package without a number of its own was held to the one of the outer package. Now the number in the root rulebook holds there, or none when the root sets none.
- `trueup init` writes no rulebook into a folder that is not a package. A pattern such as `packages/*/*` also reaches source folders, and each of them became a member. The first check then failed, because the zones of the real packages matched no file. Now `members` lists the packages it found in place of such a pattern.
- `trueup init` reads the packages of `pnpm-workspace.yaml` when they stand in square brackets, on one line or on several. It found none there, and set the whole workspace up as a single package without a word.
- A promise can be written before its code. `trueup intents` ended with an error as long as a path under `covers` matched no file. Now that is an error once a test names one of the claims, so a wrong path still cannot stand behind a pass.
- An exclamation mark in front of a pattern in a longer `covers` list is an error, and the message says what to write instead. Such a pattern looked like a way to leave a file out, and it took in every other file of the project. Each change anywhere then made the passes of that feature out of date.
- `trueup intents` no longer stops with a stack trace when a file stands where a folder used to be and the change is not staged yet. It reads the files of that folder as gone.
- `trueup intents compare` ends with an error when an intent covers less of the code than before. It printed "No promise differs" when the `covers` list got shorter. A change to the code left out then no longer made an old pass out of date, and nobody was asked. A wider list, or one that follows its code to another folder, is no error.
- Importing a type no longer makes the colocation check report the value that the type is built from. It did when only a zone with a role imported that value, such as the wiring that opens a database. The report then named the reader of the type as the only consumer, and asked you to move code that was in the right place. A baseline that holds such a finding has to be recorded again.
- A re-export and an import that only runs a file are judged like any other import. A file could pass on names from a forbidden zone, or run a file there, and every boundary and isolate rule said ok. The check for zones in a cycle, the import checks and `explain --ungoverned` missed them too. A project that holds such a line fails its check after the update. The number of edges in the first line of a report goes up as well.
- Two more ways to name a module are read. One is a type that names its module right where it is used. The other is an import that gives a name to a `require` call. Neither made an edge, so a file could reach a forbidden zone that way and every rule said ok. The checks that ask who uses a name count both as a use.
- A runner with `write` on no longer ends the check in a stack trace when its tool names a path that cannot be read. Biome does that for a path in `paths` that does not exist. The report now shows what the tool said, as it does with `write` off.
- The oxlint runner fails when one of its `paths` does not exist, and names that path. Oxlint says nothing about it as long as another path in the list exists. A typing mistake therefore left a folder unchecked, and the report was still clean.
- An agent can write the first rulebook of a new package when `protect` leaves rulebooks open to it. The guard refused that file as one in no zone, although a pattern under `members` covered its folder. `explain` said the same about it.
- `explain` names a shared sibling directory before it holds a file. In a new project it left out the ones that `except` allows, so an agent believed it could not use them.
- `trueup init` finds the packages at every depth when the workspace file names them with two stars, as in `packages/**`. It used to write a rulebook into the folder packages itself and into each folder directly below it, and missed the packages further down. Now `members` lists the packages it found.
- `trueup init` reads past a comment behind an entry of `pnpm-workspace.yaml`, or behind its packages key. It took the comment as part of the pattern, found no package, and set the whole workspace up as a single package without a word.
- A package that lies inside another one keeps its own files. The zones of the outer package came first and took them, so they were held to the rules of the wrong package. The first check after `trueup init` then failed, because the zones of the inner package matched no file. `init` also leaves those files out of the zones it writes for the outer package.
- `trueup init` gives two packages with one folder name a name each, such as admin-app and web-app, and says so. It used to write a setup that the next check could not read. A dependency between the two was also missing from the `allow` list it wrote.
- The colocation check says when an `isolate` rule keeps the readers of a value apart, and names the two setups that hold such a value. It used to send the file into the zone of those readers, where none of them could hold it for the rest. Another rule could then send it back, so an agent went in a circle. A baseline that holds the old message for such a file has to be recorded again.

## 0.15.0

### Added

- `every-text-pattern-matches-a-file` reports a pattern under `text.files` or `text.strings` that matches no file. Such a pattern used to pass without a word, so every text rule said ok and had read nothing. A project with one fails its check after the update, until the pattern is corrected or deleted.
- The eslint runner has a `write` option, as biome and oxlint do. The guide used to put the fix flag into the `command` option. Eslint then wrote while the other tools were reading, so the report could name a problem that was already repaired. Move the flag to `write` if your rulebook has it.

### Fixed

- `trueup intents` says in one short message that git cannot read the project, and what to do about it. In a folder without a repository it used to print a stack trace of its own code, which looked like a crash. With `--json` the answer stays valid JSON.
- A page with Windows line endings is read paragraph by paragraph. It used to be read as one long paragraph, so the limit on sentences refused correct text. The same happened around an empty line that holds a tab.
- A code block that shows another code block ends at the mark that opened it. It used to end at the first line of the inner block, so code was held to the text rules. In some pages the text after the block was not read at all.
- A banned word may end in a full stop or an accented letter, as "e.g." and "tří" do. Such a word was accepted in the rulebook and then never found. A short word such as "pr" is no longer reported inside a longer accented word such as "príliš".
- A banned word is found directly beside a link, inline code or an HTML comment, and between underscores that mark emphasis. The last word of every link label was missed, so a page full of links could hide it.
- A banned phrase such as "in order to" is found when it runs over a line break, in a page, a comment or a string. It was found only when all its words stood on one line.
- `trueup text calibrate` leaves a section without any text out of its count of words with nothing to look at. A heading directly above another heading counted as a section of no words, so the percentiles came out lower than your real sections.
- With the `write` option of the biome and oxlint runners, the report describes the files after the repairs. It could name a problem that oxlint had repaired in the same run, or point at a line that had moved. A second check then gave a different answer.
- Biome and oxlint repair one after the other. They used to write at the same moment, so one could undo the repairs of the other in the same file.

## 0.14.0

### Added

- The guard tells you when a shell command changed, added or removed a protected file. A command such as `rm` or `mv` went around the guard, so a rulebook could be loosened without a word. The files are compared before and after each command, and a change that the same command commits is named as well. It needs new entries in your hook settings, which the guide on the guard shows.

### Changed

- A check started inside a package reads the root rulebook and covers the whole project, as the guard already did. It used to check that package alone and said nothing about the rest. The explain and activate commands follow the same rule. To check one package on its own, name its rulebook with `--config`.

### Fixed

- A protected file is held in any letter case. macOS and Windows open claude.md and CLAUDE.md as the same file, so an agent could change it by writing the name another way.
- After an edit to a protected file is written, the guard no longer asks the agent to repair it. You may have approved that edit a moment before. The agent is told to go on if you did, and to leave the file as it is and tell you if nobody asked.
- A baseline that cannot be read is named, and the check ends with exit code 5. The guard tells the agent why the edit was not checked, and Claude Code shows it to you as well. It used to stop with an error, so edits went through unchecked without a word.
- A git worktree inside the project is passed over by the check and the guard. Its files were read as copies of the project's own, so the check reported them as duplicates and the guard refused harmless edits.
- The fallow runner starts fallow in the project root, as the other runners do. A check started in a folder below the root said that fallow was not found.
- A project that declares no `members` no longer searches its folders for packages on every edit and every check.
- `trueup docs index` prints the home page. The name also matched the page on the checks, so the command asked which one you meant and the home page had no other name.
- A sentence may start with a lowercase name such as trueup. It was counted as part of the sentence before it, so a correct text was refused for its length.
- A list of terms named terms.yml by mistake is reported, and the message gives the right name. That file was read as an intent, so the error named keys that have nothing to do with a list of terms.

## 0.13.0

### Added

- `trueup intents compare` reports a promise that changed or lost a test. It puts the promises beside the ones at an earlier commit, shows the old and the new version of each difference, and ends with an error. A new promise is listed and is never an error. A test rewritten to check something else still passes. The guide shows how to run the command on every pull request, and holds a table of who may approve a change.
- An intent file may hold an `about` key, a few sentences for somebody who is new to the feature. An optional file, .intents/terms.yaml, explains each word once for the whole project. The show command prints both.

### Changed

- An intent file can no longer be named terms.yaml directly under .intents, because that name now belongs to the list of words. Give such a file another name before you update.
- Adding a rulebook comes to you for approval the way changing one does. That covers the first rulebook of a new package, and one written in place of a rulebook that was deleted or renamed.

### Fixed

- The guard says why it did not check an edit when a rulebook cannot be read. One rulebook with a mistake in it stopped the whole check, so every edit went through without a word, edits to the rulebooks and the baseline included. The agent now gets the reason, and Claude Code shows it to you as well. The rulebooks, the baseline and the files under `protect` stay protected as long as the root rulebook can be read.
- An edit is judged by the root rulebook of the project that holds the file, whichever folder the session is in. A session inside a package took that package's rulebook as the root one, so the files listed under `protect` in the real root were open to it.
- A replacement by regular expression in a protected file is stopped before the write. The guard reviewed it only afterwards, when the file had already changed.

## 0.12.0

### Added

- `trueup intents` shows which promises of a feature have a passing test behind them. The promises are plain sentences in YAML files under `.intents`, and a test names the one it proves in its title. The command lives in a package of its own, @vismek-solutions/trueup-intents, which shares the version number of trueup and brings the Vitest reporter that records each run. A skipped, retried or outdated test never counts as a pass. The advice block for agents names the command.

## 0.11.3

### Fixed

- The guard judges an edit on the text it writes when the new text holds a dollar sequence. JavaScript read sequences such as a dollar and a backtick as patterns, so the guard judged a different file and could refuse a correct edit.
- The eslint, biome and oxlint runners run the project's own copy in node_modules/.bin and never download one. With no command given they fetched the newest release through npx, so a run could judge the code with a linter the project never installed. A missing tool now fails the run and names the binary.
- A file that does not parse, such as one holding a merge conflict marker, is reported under the-analysis-reached-files with the parser's message. The parser returns an empty program for any syntax error, so every other claim read such a file as holding no imports, exports or declarations, and said nothing about why.
- no-declaration-is-written-twice matches a copy whether or not a formatter wrapped it. Wrapping a list one item per line adds a space inside the bracket and a trailing comma, so the wrapped copy went unmatched and counted as longer. Both are now dropped before comparing and measuring, so a declaration near the size you set may now be measured a few characters shorter.
- no-prose-is-assembled-from-parts reports a list of templates joined together, as it reports a list of plain strings. Only plain strings counted as pieces, so the same passage written with templates passed.
- The guard's review after a write says the edit is written. It used to say the edit broke a rule, which an agent read as a refusal and retried an edit already on disk.
- A misspelled key inside a setting, such as one in an isolate entry, a zone or the text setting, refuses the config and names where it sits. Only top-level keys were checked, so the setting was ignored in silence.
- Every command that reads a rulebook takes --config, the guard included. Only the plain check read it: explain, activate and text calibrate refused it, and agent-instructions and the guard ignored it and searched upward from the working directory.

### Added

- The package exports IGNORED_DIRECTORIES, the directories skipped when no ignoreDirectories is set. A rulebook that adds one directory can spread it rather than copy the list.

## 0.11.2

### Fixed

- The fallow runner reads fallow 3.43.0 and later, which mark their check output as schema 11, 12 or 13. The runner refused anything but 9 and 10, so a run with the default command failed on every current fallow release. The fields it reads are the same in all five.
- A cycle from fallow names the file it starts in. It used to carry no file, so every cycle printed the same bare line and a project with many cycles saw them as one.
- A duplicate export from fallow is placed at its first location and names the others. It used to carry no file.
- A dependency finding from fallow names the package rather than the package.json it sits in, and an unlisted dependency is placed at the file that imports it.
- An unused enum or class member from fallow names the member under its parent, such as Color.Blue, rather than repeating the file path.
- A fallow finding that names nothing but its file, such as an unused file, no longer repeats the path in its message. The message is part of the baseline key, so an accepted finding of that kind reports as new until it is accepted again.
- A fallow finding keeps the severity fallow gave it, so a rule fallow reports as a warning, such as dev-dependencies-in-production, prints as a warning rather than an error. The runner's severity option still overrides fallow for every finding when it is set.

### Changed

- The fallow runner's default command runs fallow 3.57.0 instead of the latest release, so a new fallow schema no longer breaks a project that set no command. Each trueup release moves the pin.

## 0.11.1

### Fixed

- The guidance on `no-declaration-is-written-twice` told an agent to write the shared file first, which the guard refuses when that file already exists. It now gives the order for each case: a new file is written before the copies go, and an existing file receives the declaration after they are gone.
- Guidance that described the tool wrongly now matches it. Renaming a copy does not close a duplicate finding, a re-export does not close a boundary finding, and `doorsFromExports` needs the api zones removed in the same edit.
- A change the review budget could not measure and a project with no `tests` zone each print their own remedy.
- `no-value-is-declared-away-from-its-only-consumer` reported a type imported without the `type` keyword, so the result depended on how the import was written. An interface or a type alias now counts as a type however it is imported. A name declared as both a value and a type still counts as the value.
- Setting `doorsFromExports` on a member that still declares an api zone now names the fix in its error.

### Changed

- Every claim's guidance now says what is wrong, what to do and which fix to avoid, and leaves out the history and the reasoning.
- A file whose only export has one consumer now gets the finding that moves the whole file, as a file with several exports already did. The message is part of the baseline key, so an accepted finding of that shape reports as new until it is accepted again.

## 0.11.0

### Fixed

- The fallow runner reads the output of fallow 3.32.0 and later. Those versions mark their check output as schema 10, and the runner refused anything but 9, so every run failed. Schema 10 only adds a policy rule kind, so the runner reads both and reports the same findings from each.

## 0.10.0

### Changed

- `trueup guard` and the full check keep what they learn from each file in a `.trueup-cache` folder at the project root. A file is parsed again only once its text changes. On a project of about 2,900 files a guarded edit went from about 3.1 seconds to about 1.35.
- Each file is parsed once per run rather than once for each kind of fact a claim asks about.
- `.trueup-cache` joins the directories the analysis never walks into. A rulebook that sets `ignoreDirectories` replaces that list and should name it too.

## 0.9.0

### Fixed

- `trueup guard` reviews a write Cursor has already made. Cursor names the event in camelCase, so the guard judged the finished write as a new one and answered with a refusal Cursor never reads. The findings now reach the agent in the field Cursor reads after a tool runs.
- `trueup guard` refuses an edit to the rulebook under Cursor. Cursor lets a write through when a hook asks for approval, so the approval request let the edit land. Under Cursor it is now a refusal, as in the Claude Code modes that ask nobody.

## 0.8.0

### Added

- The root config takes `deferAtWrite`, a list of claim names that `trueup guard` lets through on every write, to a new file or an existing one. Work in flight is no longer refused for an order it does not need, such as a component written before its stylesheet or a file before the one it imports. The full check still reports every deferred claim.
- A name in `deferAtWrite` that matches no claim the run makes is reported in a notice, since the guard keeps refusing that claim. `trueup activate` lists the deferred claims among its settings.

## 0.7.0

### Fixed

- `trueup guard` judges an edit to a file in another git worktree of the project by that worktree's own rulebook and baseline. Such a file sat outside the project the guard had found, so the edit was let through unchecked. A link to the worktree, such as a slot directory, reaches it too.
- `trueup guard` reads a Serena tool under any server name, so a second server bound to a worktree is checked like the first. Its replacement went unread before the write, and its rename and bulk replace were reviewed on the named file alone.

## 0.6.0

### Changed

- `trueup explain` answers for every path it is given rather than the first alone, opening the project once. Paths that get the same answer share one block, and the custom rules that also run are named once at the end.
- `trueup explain` prints its answer in tags, such as a may-reach tag around the zones a file may reach, with one item to a line. An agent reads where each part starts and ends instead of counting columns. The zones a file may not reach are left out, since they are everything the may-reach list leaves out, and zones that share a path prefix are nested under it. Every form of the command is tagged: a path, a name, a new file, and the ungoverned pairs.
- `trueup explain` names a custom rule from a workspace member only when an explained path falls inside that member, since the rule sees nothing else. A rule in the root config is still named for every path.
- `trueup explain` says a part of a sibling group is kept apart from every other part of it, rather than naming each one. The shared parts it may still reach are the only exception, and they keep their list.
- `trueup activate` prints the session start block in the same tags. Each section, each zone's reach and each setting has a tag of its own. Every list holds one item to a line, where names used to be joined by dots in padded columns.
- `trueup --dots`, `trueup --next` and a refusal from `trueup guard` print in the same tags. Each failing claim is a claim tag holding its findings, one to a line, and then its guidance. A ruled line and indentation used to separate them. The zones a refused file may reach are listed one to a line. The full report keeps its columns, since people read it.

### Fixed

- The dots report says 1 file and 1 edge where it said 1 files and 1 edges.
- The silent list in `trueup explain --ungoverned` says its zones are ones no boundary rule starts from. It said no rule named them, which a zone in an allow list contradicts.
- Explaining a file that already exists no longer reads it as empty, which emptied the vocabulary a domain file contributes when it was explained beside a new file.

## 0.5.0

### Added

- Claims read the markdown a project names under `text`. They report a banned mark, a banned word, and a sentence or paragraph past a length limit. They also report an inline code span holding more than a path, and a link whose text says nothing about where it goes. The write-time guard rules on them too.
- A section that explains at length with nothing to look at is reported, which is the one prose claim that asks for something rather than banning it. It warns and never refuses an edit.
- The prose commands sit under one name, `trueup text`, which lists them when asked for help. The first is `trueup text calibrate`, which prints the distribution behind each length limit, with the number of findings the configured limit and each percentile would report.
- Naming modules under `text.strings` holds the prose written into their strings to the same claims. It adds `no-prose-is-assembled-from-parts`, which asks that a passage is written as one string rather than joined when the code runs. A template carrying a value is read with the value blanked.
- Setting `comments` under `text` holds the comments in the code to the same claims. A parser finds them, so a marker inside a string is not one, and each comment is read on its own.
- The session start block names what the prose claims hold and every limit in force. An agent reads the numbers before its first draft rather than meeting them in a refusal.

### Fixed

- Two delegated findings carrying the same message about one file need two baseline entries. Both were accepted on one, so the second passed as known.

## 0.4.0

### Added

- A zone written to serve the layer above it says so with `shared`, and the colocation check then counts parts of its consumer rather than zones. Where an isolation rule names siblings, the part is the sibling directory; where nothing groups the readers, it is the reading file. A component that several routes read is no longer reported, one that never leaves a single route still is, and the finding names the directory it belongs in.

### Changed

- The activate block marks a shared zone beside its role, so an agent can see why a component nothing else reads goes unreported.

## 0.3.0

### Added

- The github flag writes the report as SARIF, the format GitHub code scanning reads, so a finding lands on the line that caused it in a pull request. The remedy travels as the rule's help text, and a violation the baseline already accepted arrives as a warning rather than an error. A clean run still writes a run with no results, which is what closes the alerts a branch fixed.
- The npm page links to the guides and to the issue tracker, through homepage and bugs fields in the manifest.

### Changed

- The readme the npm page is built from lives at the root of the repository and is copied into the package when it is packed. Its links now point at the published guides rather than at files in the repository, so they resolve wherever the page is read.

## 0.2.0

### Fixed

- The explain command called with no path exits 4, an argument it does not know. It exited 3, which means no rulebook found.
- The json flag leaves out the guidance of a claim that found nothing. It carried every claim's guidance, which on a clean run was most of the output.
- A next filter naming no claim exits 4 on an otherwise clean run. It exited 0, so a typo passed as a clean check. A run with errors or a stale baseline keeps its own code.
- The boundary claim and the seam claim run only when `boundaries` or `seams` is set, as the guides already said. Both ran on every project and reported a pass on rules nobody had written.
- Two flags asking for different reports are refused with exit 4. One of them won quietly and the other was dropped.
- Accepting a baseline reports the entries it dropped as well as the ones it took. A run that only dropped entries said nothing new.
- An export that production reaches through a lazy import is no longer reported as one only tests use. The import names the module rather than a name inside it, so nothing in it says the tests are the only readers.
- A zone whose rule allows every other zone is no longer described as one no rule constrains. That line is how an unguarded zone is spotted, so it has to mean what it says.
- A claim name given to the docs command prints the page that explains that claim. It printed a list of every page mentioning the name and asked for one of them. Each guide names the claims it explains under `claims` in its frontmatter.

### Added

- The next flag takes the config key that turns a claim on, so `--next=seams`, `--next=duplication` and `--next=colocation` each reach their claim. A fragment of a claim name still works as before.
- The npm page links back to the source, through a repository field in the manifest.
- An import awaited while the program runs is an edge onto the module it names, so the boundary, cycle and isolation claims judge it. It was invisible. A specifier the program builds as it runs is still not followed.

### Changed

- The list shown when a next filter names no claim gives each claim the config key that turns it on.
- The coverage line counts the edges that reach a whole module rather than a name inside it. They were in the total and in none of the columns under it.
- The activate command groups the zones of a package under the path they share, and names a whole package once where a zone may reach all of it, as `server/*`. A reach covering most of the tree says what it leaves out instead, and a short reach is still listed. On a workspace of 50 zones the block went from 12936 to 10938 bytes.
- The remedy printed with a boundary finding names the api zone that closed the target, when the import crossed from one package to another. It described the refusal without naming the door.

## 0.1.0

The first published release.

### Added

- Zones, which name a group of files by where the files sit, and boundaries, which say what each zone may reach.
- A graph built from resolved symbols rather than from import text, so a chain of re-exports leads to the file where a name is actually written.
- Seam rules, which stop reusable code naming a domain concept it never imported. The vocabulary comes from the domain zone itself and is worked out on every run.
- Isolation rules, which keep sibling directories out of each other.
- Placement checks: a value declared away from its only reader, a file serving two readerships, and a test reaching an internal. The same group covers an export that exists only for a test, and a directory holding too many files.
- Duplication at declaration granularity, which reports the same body written twice and names where a shared copy could live.
- Rules you write yourself, reading a small facade over the project rather than the syntax tree.
- Monorepo members, where each package declares what it reaches and the root declares what nobody may.
- Delegated tools, so findings from biome, oxlint and fallow arrive in the same report under the same exit code.
- A baseline, which accepts the findings standing now so that only new ones fail.
- The guard command, which rules on an edit before it is written and refuses an edit to the rulebook outright.
- Reports as text, as one mark per claim, as JSON, and as a GitLab code quality artifact.
- The init command, which writes a rulebook by reading the shape a project already has.
- The explain command, which answers where a file belongs, where a new file may live, what a cut would cost, and which pairs of zones no rule refuses.
- The activate and agent-instructions commands, which hand an agent the shape of the project and the commands to reach for.
- The guides, copied into the package and read a page at a time with the docs command.
