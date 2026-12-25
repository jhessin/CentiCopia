/** Plain-language confirmation text for party merge and split actions. */

import { describe, expect, it } from 'vitest';
import {
  mergeConfirmation,
  splitConfirmation,
} from '../src/ui/partyMergeSplitMessages';

describe('party merge and split messages', () => {
  it('explains a merge without technical jargon', () => {
    const message: string = mergeConfirmation('Acme LLC', ['Acme West']);
    expect(message).toContain('Merge "Acme West" into "Acme LLC"?');
    expect(message).toContain('aliases and transactions');
    expect(message).toContain('"Acme West" will become an alias');
  });

  it('explains a multi-party merge in plain language', () => {
    const message: string = mergeConfirmation('Acme LLC', [
      'Acme West',
      'Acme East',
    ]);
    expect(message).toContain(
      'Merge "Acme West", "Acme East" into "Acme LLC"?',
    );
    expect(message).toContain('merged parties will become aliases');
  });

  it('lists the aliases and explains what happens to past transactions', () => {
    const message: string = splitConfirmation('Acme West Co', [
      'Acme West',
      'Acme East',
    ]);
    expect(message).toContain(
      'Create "Acme West Co" from "Acme West", "Acme East"?',
    );
    expect(message).toContain('Transactions that originally used those names');
    expect(message).toContain('Older transactions without a recorded name');
  });
});
