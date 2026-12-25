/**
 * Plain-language confirmation messages for merging and splitting parties.
 * Inputs: party names and chosen aliases. Outputs: confirmation text shown by
 * window.confirm. Pure functions with no DOM or database access.
 */

/** Confirmation text for folding one party into another. */
export function mergeConfirmation(
  keepName: string,
  removeName: string,
): string {
  return (
    `Merge "${removeName}" into "${keepName}"? ` +
    `All of its aliases and transactions will move to "${keepName}", ` +
    `and "${removeName}" will become an alias.`
  );
}

/** Confirmation text for splitting selected aliases into a new party. */
export function splitConfirmation(
  newName: string,
  aliases: readonly string[],
): string {
  const names: string = aliases
    .map((alias: string): string => `"${alias}"`)
    .join(', ');
  return (
    `Create "${newName}" from ${names}? ` +
    'Transactions that originally used those names will move to the new party. ' +
    'Older transactions without a recorded name stay with the original party.'
  );
}
