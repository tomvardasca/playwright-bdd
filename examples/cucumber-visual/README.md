# Cucumber-style screenshot benchmark

This opt-in example uses the same World fixture pattern as [cucumber-style](../cucumber-style). Each Examples row gets its own World and Playwright test. Chromium runs offline with one worker, a fixed viewport and local HTML supplied by `page.setContent()`. The default `npm run examples` skips this benchmark.

## Run locally

From the repository root, install the locked dependencies and build the local package. Skip the browser installation if the matching Chromium build is already installed.

```sh
npm ci
npm run examples:build
npx playwright install chromium
cd examples/cucumber-visual
npm test
```

`npm test` generates four scenarios, creates fresh golden images and runs a separate comparison against them. Run `npm test -- 100` for 100 scenarios and 400 screenshot assertions **per pass**. The first pass writes images. Only the second pass measures matching.

## Repeat comparisons

Create a baseline once, then use the run ID printed by the command in place of `run-Ab12Cd`.

```sh
npm run golden -- 100
npm run match -- run-Ab12Cd
npm run match -- run-Ab12Cd
```

The runner prints the elapsed wall time of each child command, including startup. Compare the `playwright test --update-snapshots=none` runs on the same host and browser build. They reuse the generated tests and goldens. Run `golden` again after changing the outline or switching environments.

To check that a real visual difference fails, run the following command separately. It changes the table caption color after the page comparison. Expect a nonzero exit, a failed `small-1-allocated-table.png` comparison and a diff image under the run's `results-*` directory. A subsequent `match` should still pass.

```sh
npm run mismatch -- run-Ab12Cd
```

Golden creation uses `--update-snapshots=all` only in a new, Git-ignored `.cache/run-*` directory. Each snapshot name includes the account, phase and target. Comparisons use `--update-snapshots=none`, so missing or changed images fail. Each Playwright invocation has a separate results directory. Remove the individual run directory when finished.

## Repeat small runs faster

On Node 26, use a local compile cache for repeated generation and test commands. The first run populates the cache. Use a private, writable directory outside the generated test tree and reuse it across runs. For example, in a POSIX shell, run the following from the example directory.

```sh
export NODE_COMPILE_CACHE="$PWD/.cache/node"
npm run golden -- 4
```

For this static Chromium example, try uncapped frames when comparing existing screenshots. Replace the sample ID with the one from the golden run.

```sh
npm run match -- run-Ab12Cd
BDD_FAST_FRAMES=1 npm run match -- run-Ab12Cd
BDD_FAST_FRAMES=1 npm run mismatch -- run-Ab12Cd
```

The last command should fail and produce a diff. The frame option affects only the match and mismatch commands. It keeps reference generation, snapshot thresholds and retries unchanged. It can reduce wall time but consume more CPU. It changes requestAnimationFrame timing, so leave it off for animated or timing-sensitive tests and on CPU-constrained workers. The compile cache works independently. Unset NODE_COMPILE_CACHE to disable it.

## Count the workload

The runner cycles through the four seed rows in [accounts.feature](features/accounts.feature), giving each account a unique ID. It writes up to 100 Examples rows per generated feature file to keep individual Playwright specs small. Every fourth account starts with 1,000 transfers. The full history is rendered in a scrollable list and its item count is checked.

Each scenario executes 17 Gherkin steps, including 12 parameterized transfers. Three DataTables supply and verify the balances, and a DocString checks the final statement. The allocated and returned states each have a page and a table locator `toHaveScreenshot` assertion. The Playwright reporter counts completed Gherkin steps and screenshot assertions, including any failed assertion.

To exercise the same outline without a browser, run the following command. It generates 2,000 scenarios across 20 feature files in a separate `.cache/data-*` directory and executes 34,000 steps with the table and DocString checks enabled and zero screenshots.

```sh
npm run nonvisual -- 2000
```
