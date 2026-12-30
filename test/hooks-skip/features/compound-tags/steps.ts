import { AfterWorker, Given } from '../fixtures';

Given('a step that registers a conditional hook', () => {
  AfterWorker({ tags: '@with\\(parentheses\\) and not @disabled' }, ({ log }) => {
    log('AfterAll conditional');
  });
});
