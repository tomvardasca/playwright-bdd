import { PickleWithLocation } from '../gherkin/types';
import { BddFileData } from './types';

export function findBddTestData(data: BddFileData, line: number, sourceMapped: boolean) {
  return findByLine(data, line, (test) => (sourceMapped ? test.pickleLine : test.pwTestLine));
}

export function findPickleByLine(pickles: PickleWithLocation[], line: number) {
  return findByLine(pickles, line, (pickle) => pickle.location.line);
}

// Gherkin compiles scenarios and example rows in source order. The generator emits tests
// in that same order, so both source and generated lines stay sorted even after tag filtering.
function findByLine<T>(items: readonly T[], line: number, getLine: (item: T) => number) {
  let low = 0;
  let high = items.length - 1;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const item = items[mid];
    const itemLine = getLine(item);
    if (itemLine === line) return item;
    if (itemLine < line) low = mid + 1;
    else high = mid - 1;
  }
}
