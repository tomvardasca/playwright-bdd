import type { PickleStepArgument } from '@cucumber/messages';
import { calculateSha1 } from '../utils';
import type { StepData } from './test';

const helperName = 'bddDataTable';
// Each cell adds a nested object for Babel to transform. Keep small tables readable in the step.
const minCells = 8;
const maxKeyLength = 1024;

/** Store each distinct large table once per generated spec. */
export class DataTableArgs {
  private readonly indexes = new Map<string, number>();
  private readonly tables: string[] = [];

  constructor(private quote: (json: string) => string) {}

  format(argument: PickleStepArgument, inlineTables: boolean) {
    const json = JSON.stringify(argument);
    const rows = argument.dataTable?.rows;
    // Gherkin enforces the same cell count in every row.
    if (inlineTables || !rows?.length || rows.length * rows[0].cells.length < minCells) {
      // JSON permits literal line separators. They shift source maps for subsequent Examples.
      return json.replaceAll('\u2028', '\\u2028').replaceAll('\u2029', '\\u2029');
    }

    return `${helperName}(${this.getIndex(json)})`;
  }

  render() {
    if (!this.tables.length) return [];
    // Only the serialized strings are shared. Each invocation gets a fresh PickleStepArgument.
    return [
      `function ${helperName}(index) { return JSON.parse(bddDataTables[index]); }`,
      'const bddDataTables = [',
      ...this.tables.map((json) => `  ${this.quote(json)},`),
      '];',
      '',
    ];
  }

  private getIndex(json: string) {
    // Repeated steps can reuse the last entry without hashing it again.
    if (this.tables.at(-1) === json) return this.tables.length - 1;

    // V8 can hash very long strings by length alone. Tables often share a long prefix.
    const key = json.slice(-maxKeyLength);
    const index = this.indexes.get(key);
    if (index === undefined) return this.add(key, json);
    if (this.tables[index] === json) return index;
    return this.getIndexByHash(json);
  }

  private getIndexByHash(json: string) {
    // When suffixes match, avoid scanning all candidates. Even a digest hit needs an exact match.
    const hash = calculateSha1(json);
    const match = this.indexes.get(hash);
    if (match !== undefined && this.tables[match] === json) return match;
    return this.add(hash, json);
  }

  private add(key: string, json: string) {
    const index = this.tables.length;
    this.tables.push(json);
    this.indexes.set(key, index);
    return index;
  }
}

// All step fixtures in a test or background are in scope at every step call.
export function hasDataTableHelperFixture(steps: StepData[]) {
  // Fixture parsing preserves Unicode escapes, but JavaScript resolves them in bindings.
  return steps.some(({ fixtureNames }) =>
    fixtureNames.some((name) => name === helperName || name.includes('\\u')),
  );
}
