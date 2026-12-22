# trueup intents

This package shows which promises of a feature have a passing test behind them. You write each promise as a plain sentence, and the title of a test names the promise it proves. A test that was skipped, retried or run on older code never counts as a pass.

It adds the `intents` command to [trueup](https://www.npmjs.com/package/@vismek-solutions/trueup), so install both. You also need git, Node 24 and Vitest 5, or newer versions of them.

```sh
npm install --save-dev @vismek-solutions/trueup @vismek-solutions/trueup-intents
```

The guide [What a feature promises](https://vismek-solutions.github.io/trueup/checks/intents/) takes you from the first promise to the first report.
