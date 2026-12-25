/**
 * Selection state shared by the merge/split form wiring and submit handlers.
 * Inputs: checkbox changes in the UI. Outputs: two sets of ids/alias keys read
 * when the forms are submitted. No DOM or DB access.
 */

/** Party ids checked as "merge into the kept party". */
export const selectedRemoveIds: Set<string> = new Set();

/** Normalized alias keys checked for splitting into a new party. */
export const selectedAliasKeys: Set<string> = new Set();
