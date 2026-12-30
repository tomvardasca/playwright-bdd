import { AfterWorker, Given } from '../fixtures';

AfterWorker({ tags: '@added' }, ({ log }) => {
  log('AfterAll added tag');
});

Given('a step that registers hooks', ({ $tags }) => {
  $tags.push('@added');
  AfterWorker({ tags: '@other' }, ({ log }) => log('AfterAll late tagged'));
  AfterWorker(({ log }) => log('AfterAll late global'));
});
