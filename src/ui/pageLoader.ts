/**
 * Load the HTML page fragments into the shell's #page-container.
 * Inputs: none (fixed list of page names). Output: resolves after every
 * fragment is in the DOM, in nav order. Depends on browser fetch and the static
 * files in public/pages/. Throws when a fragment is missing or unreachable.
 */

/** Page names in the same order as the sections in the nav. */
export const PAGE_NAMES = [
  'accounts',
  'parties',
  'categories',
  'import',
] as const;

/**
 * Fragment version, kept in sync with CACHE_NAME in public/sw.js. Bump both
 * whenever fragment markup changes so cached files never mix with new JS.
 * The query string also forces a network fetch past an older service worker.
 */
export const FRAGMENT_VERSION = '8';

/**
 * Fetch every page file, then insert all of them into the shell.
 * Fetching first means a missing file fails before any page is mounted, so the
 * UI modules never see a half-built DOM. The fragments are static files shipped
 * with the app (not user input), so inserting their markup is safe.
 * Inputs: none. Output: resolves once #page-container holds all four views.
 * Side effects: writes markup into #page-container.
 */
export async function loadPages(): Promise<void> {
  const container = document.querySelector<HTMLElement>('#page-container');
  if (container === null)
    throw new Error('Missing UI element: #page-container');

  const fragments = await Promise.all(
    PAGE_NAMES.map(async (name): Promise<string> => {
      const response = await fetch(`/pages/${name}.html?v=${FRAGMENT_VERSION}`);
      if (!response.ok) {
        throw new Error(
          `Could not load ${name}.html (HTTP ${response.status})`,
        );
      }
      return response.text();
    }),
  );

  container.innerHTML = fragments.join('\n');
}
