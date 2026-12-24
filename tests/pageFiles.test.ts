/**
 * Contract tests for the shell in index.html and the four per-page fragments in
 * public/pages/. These protect the HTML split: every view must load from its
 * own file and no IDs or form labels may collide across files.
 */

import { describe, expect, it } from 'vitest';
import shell from '../index.html?raw';
import sw from '../public/sw.js?raw';
import accountsHtml from '../public/pages/accounts.html?raw';
import categoriesHtml from '../public/pages/categories.html?raw';
import importHtml from '../public/pages/import.html?raw';
import partiesHtml from '../public/pages/parties.html?raw';
import { PAGE_NAMES } from '../src/ui/pageLoader';

const fragments: Record<string, string> = {
  accounts: accountsHtml,
  parties: partiesHtml,
  categories: categoriesHtml,
  import: importHtml,
};

/** Collect every id="..." attribute value in an HTML string. */
function ids(html: string): string[] {
  return [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
}

describe('per-page HTML files', () => {
  it('loads each view from its own fragment with the expected root id', () => {
    expect(Object.keys(fragments)).toEqual([...PAGE_NAMES]);
    expect(shell).toContain('<main id="page-container"></main>');
    for (const [name, html] of Object.entries(fragments)) {
      expect(html).toContain(`id="view-${name}"`);
      expect(html).toContain('class="dashboard"');
      if (name !== 'accounts') expect(html).toContain('hidden');
    }
  });

  it('keeps all static element ids unique across the shell and fragments', () => {
    const allIds = [shell, ...Object.values(fragments)].flatMap(ids);
    expect(new Set(allIds).size).toBe(allIds.length);
  });

  it('keeps every label for="..." pointing at an element in the same file', () => {
    for (const html of [shell, ...Object.values(fragments)]) {
      const targets = new Set(ids(html));
      for (const match of html.matchAll(/\bfor="([^"]+)"/g)) {
        expect(targets.has(match[1])).toBe(true);
      }
    }
  });

  it('precaches every page fragment in the service worker', () => {
    for (const name of Object.keys(fragments)) {
      expect(sw).toContain(`'/pages/${name}.html'`);
    }
  });
});
