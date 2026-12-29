// Commander exits after printing help, so inspect the CLI's module cache on exit.
process.on('exit', () => {
  for (const name of ['@playwright/test', '@cucumber/gherkin']) {
    if (require.cache[require.resolve(name)]) {
      process.stderr.write(`Unexpectedly loaded ${name} while printing help\n`);
      process.exitCode = 1;
    }
  }
});
