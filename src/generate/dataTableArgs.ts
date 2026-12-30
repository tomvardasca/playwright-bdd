import type { PickleStepArgument } from '@cucumber/messages';
import type { StepData } from './test';

const helperName = 'bddDataTable';
// Each cell adds a nested object for Babel to transform. Keep small tables readable in the step.
const minCells = 8;

/** Store each distinct large table once per generated spec. */
export class DataTableArgs {
  private readonly indexes = new Map<string, number>();

  constructor(private quote: (json: string) => string) {}

  format(argument: PickleStepArgument, inlineTables: boolean) {
    const json = JSON.stringify(argument);
    const rows = argument.dataTable?.rows;
    // Gherkin enforces the same cell count in every row.
    if (inlineTables || !rows?.length || rows.length * rows[0].cells.length < minCells) return json;

    let index = this.indexes.get(json);
    if (index === undefined) {
      index = this.indexes.size;
      this.indexes.set(json, index);
    }
    return `${helperName}(${index})`;
  }

  render() {
    if (!this.indexes.size) return [];
    // Only the serialized strings are shared. Each invocation gets a fresh PickleStepArgument.
    return [
      `function ${helperName}(index) { return JSON.parse(bddDataTables[index]); }`,
      'const bddDataTables = [',
      ...Array.from(this.indexes.keys(), (json) => `  ${this.quote(json)},`),
      '];',
      '',
    ];
  }
}

// All step fixtures in a test or background are in scope at every step call.
export function hasDataTableHelperFixture(steps: StepData[]) {
  // Fixture parsing preserves Unicode escapes, but JavaScript resolves them in bindings.
  return steps.some(({ fixtureNames }) =>
    fixtureNames.some((name) => name === helperName || name.includes('\\u')),
  );
}
