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
import { FRAGMENT_VERSION, PAGE_NAMES } from '../src/ui/pageLoader';
import domCatalog from '../src/ui/dom.ts?raw';
import partyDomCatalog from '../src/ui/partyDom.ts?raw';
import csvDomCatalog from '../src/ui/csvDom.ts?raw';
import snapshotDomCatalog from '../src/ui/snapshotDom.ts?raw';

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

  it('keeps the parties page actions visible and the party list collapsible', () => {
    const actionPos = fragments.parties.indexOf('class="parties-actions"');
    const mergePos = fragments.parties.indexOf('id="merge-parties-form"');
    const listPos = fragments.parties.indexOf('id="party-list-panel"');
    expect(actionPos).toBeGreaterThan(-1);
    expect(mergePos).toBeGreaterThan(actionPos);
    expect(listPos).toBeGreaterThan(actionPos);
    expect(fragments.parties).toContain(
      '<details class="panel" id="party-list-panel" open>',
    );
    expect(fragments.parties).toContain(
      '<summary id="parties-title">Parties</summary>',
    );
  });

  it('offers a fuzzy search field for the parties to merge', () => {
    expect(fragments.parties).toContain('for="merge-remove-filter"');
    expect(fragments.parties).toContain('id="merge-remove-filter"');
    expect(fragments.parties).toContain('id="merge-remove-options"');
    expect(partyDomCatalog).toContain("'#merge-remove-filter'");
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
    expect(sw).toContain(`centicopia-v${FRAGMENT_VERSION}`);
  });

  it('contains every static element id the UI looks up', () => {
    const allIds = new Set([shell, ...Object.values(fragments)].flatMap(ids));
    const catalogs = [
      domCatalog,
      partyDomCatalog,
      csvDomCatalog,
      snapshotDomCatalog,
    ].join('\n');
    const lookedUp = [
      ...catalogs.matchAll(/getElement<[^>]+>\(\s*'#([^']+)'/g),
    ].map((match) => match[1]);
    expect(lookedUp.length).toBeGreaterThan(50);
    for (const id of lookedUp) {
      expect(allIds.has(id), `Missing UI element: #${id}`).toBe(true);
    }
  });
});
