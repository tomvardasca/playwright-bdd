import fs from 'node:fs';
import path from 'node:path';

// Record registrations in the watch parent, including files that would never emit a CLI event.
if (process.argv.includes('--watch')) {
  for (const method of ['watch', 'watchFile']) {
    const watch = fs[method];
    fs[method] = (file, ...args) => {
      process.stdout.write(`[watch] ${path.relative(process.cwd(), file)}\n`);
      return watch(file, ...args);
    };
  }
}
