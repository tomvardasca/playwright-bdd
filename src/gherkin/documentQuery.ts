/**
 * Helper to query data from loaded gherkin document.
 * See PICKLES.md.
 */

/* eslint-disable max-nested-callbacks */

import { AutofillMap } from '../utils/AutofillMap';
import { GherkinDocumentWithPickles, PickleWithLocation } from './types';

export class GherkinDocumentQuery {
  private astNodeIdsToPickles = new AutofillMap<string, PickleWithLocation[]>();

  constructor(private gherkinDocument: GherkinDocumentWithPickles) {
    this.mapAstNodeIdsToPickles();
  }

  get pickles() {
    return this.gherkinDocument.pickles;
  }

  hasPickles() {
    return this.pickles.length > 0;
  }

  /**
   * Returns pickle for astNodeId.
   * Pickle is executable entity including background steps
   * and steps titles with substituted example values.
   *
   * AstNodeId can represent here:
   * - bg scenario: maps to several pickles
   * - scenario: maps to single pickle
   * - scenario outline: maps to several pickles (for each example row)
   * - example row: maps to single pickle
   */
  getPickles(astNodeId: string) {
    return this.astNodeIdsToPickles.get(astNodeId) || [];
  }

  private mapAstNodeIdsToPickles() {
    this.pickles.forEach((pickle) => {
      pickle.astNodeIds.forEach((astNodeId) => {
        this.astNodeIdsToPickles.getOrCreate(astNodeId, () => []).push(pickle);
      });
    });
  }
}
