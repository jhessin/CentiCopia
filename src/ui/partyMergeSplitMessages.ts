/**
 * Plain-language confirmation messages for merging and splitting parties.
 * Inputs: party names and chosen aliases. Outputs: confirmation text shown by
 * window.confirm. Pure functions with no DOM or database access.
 */

/** Confirmation text for folding one or more parties into another. */
export function mergeConfirmation(
  keepName: string,
  removeNames: readonly string[],
): string {
  const names: string = removeNames
    .map((name: string): string => `"${name}"`)
    .join(', ');
  const subject: string =
    removeNames.length === 1 ? `"${removeNames[0]}"` : names;
  const aliasText: string =
    removeNames.length === 1
      ? `and "${removeNames[0]}" will become an alias.`
      : 'and the merged parties will become aliases.';
  return (
    `Merge ${subject} into "${keepName}"? ` +
    `All of their aliases and transactions will move to "${keepName}", ` +
    aliasText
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
