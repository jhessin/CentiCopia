/**
 * Tiny fuzzy text matcher for filter fields. Inputs: a user query and a
 * candidate label. Output: true when every query character appears in order in
 * the label (case-insensitive). Used by UI filter inputs; no DOM or DB access.
 */

/** Return whether query fuzzy-matches text by ordered character subsequence. */
export function fuzzyMatch(query: string, text: string): boolean {
  const q: string = query.trim().toLowerCase();
  if (q.length === 0) return true;
  const t: string = text.toLowerCase();
  let qi: number = 0;
  for (let ti: number = 0; ti < t.length && qi < q.length; ti += 1) {
    if (t[ti] === q[qi]) qi += 1;
  }
  return qi === q.length;
}
