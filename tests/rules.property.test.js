/**
 * Property-based tests for src/rules.js
 * Task 2.2 — Requirements: 2.1–2.8
 *
 * Property 1: Trick-matched input produces a Finding
 * Property 2: Non-matching input produces no Finding for that rule
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { rules } from '../src/rules.js';

// ─── Trigger vocabulary per rule ────────────────────────────────────────────
// These are known trigger phrases straight from the design doc.

const TRIGGER_PHRASES = {
  Code_Thief: ['OTP', 'one-time', 'one time', 'verification code', 'registration code', 'one-time PIN'],
  PIN_Grabber: ['mobile money PIN', 'account PIN', 'send your PIN', 'enter your PIN', 'share your PIN', 'confirm your PIN'],
  Fake_Prize: ['you have won', "you've won", 'claim your reward', 'claim your prize', 'you are a winner', 'lucky winner'],
  Fake_Loan: ['instant loan', 'emergency loan', 'quick loan', 'upfront fee', 'borrow right now'],
  Friend_in_Trouble: ['stranded', 'can you send me', 'urgent need money'],
  WhatsApp_Hijack: ['6-digit code', 'six digit code', 'code by mistake', 'Linked devices', 'pairing code', 'vote for my', 'WhatsApp support'],
  // Fake_EcoCash_Link is handled separately — URL-based, not phrase-based
};

// A set of all trigger vocabulary across all text-based rules (for Property 2)
const ALL_TRIGGER_PHRASES = Object.values(TRIGGER_PHRASES).flat();

// Escape a string for use in a regex
function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Arbitrary non-trigger text: letters, digits, spaces — but none of the trigger phrases
const safeTextArb = fc
  .stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,;!?'.split('')), { minLength: 0, maxLength: 60 })
  .filter((s) => {
    const lower = s.toLowerCase();
    return ALL_TRIGGER_PHRASES.every((phrase) => !lower.includes(phrase.toLowerCase()));
  });

// ─── Property 1: Trick-matched input produces a non-empty span array ─────────

describe('Property 1 — trigger phrase always produces a span', () => {
  // Feature: unmask, Property 1

  for (const [ruleId, phrases] of Object.entries(TRIGGER_PHRASES)) {
    const rule = rules.find((r) => r.id === ruleId);
    if (!rule) continue;

    it(`${ruleId}: any trigger phrase surrounded by arbitrary padding produces ≥1 span`, () => {
      fc.assert(
        fc.property(
          fc.constantFrom(...phrases),
          safeTextArb,
          safeTextArb,
          (phrase, prefix, suffix) => {
            const input = `${prefix} ${phrase} ${suffix}`;
            const spans = rule.match(input);
            return spans.length > 0;
          }
        ),
        { numRuns: 100 }
      );
    });
  }
});

// ─── Property 1 (EcoCash variant) ────────────────────────────────────────────

describe('Property 1 — Fake_EcoCash_Link: lookalike URL always flagged', () => {
  // Feature: unmask, Property 1

  const rule = rules.find((r) => r.id === 'Fake_EcoCash_Link');

  // Generate URLs that contain "ecocash" but have a non-whitelisted hostname
  const lookalikeDomainArb = fc
    .tuple(
      fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789-'.split('')), { minLength: 2, maxLength: 10 }),
      fc.constantFrom('.com', '.net', '.org', '.info', '.xyz', '.io')
    )
    .map(([sub, tld]) => `ecocash-${sub}${tld}`)
    .filter((h) => h !== 'ecocash.co.zw' && h !== 'ecocashholdings.co.zw');

  const lookalikPathArb = fc.stringOf(
    fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz/0123456789'.split('')),
    { minLength: 0, maxLength: 20 }
  );

  it('any URL with "ecocash" on a non-whitelisted host produces ≥1 span', () => {
    fc.assert(
      fc.property(lookalikeDomainArb, lookalikPathArb, (host, path) => {
        const url = `https://${host}/${path}`;
        const spans = rule.match(url);
        return spans.length > 0;
      }),
      { numRuns: 100 }
    );
  });
});

// ─── Property 2: Non-trigger text produces no span for any text-based rule ───

describe('Property 2 — non-trigger text produces no span', () => {
  // Feature: unmask, Property 2

  const textRuleIds = Object.keys(TRIGGER_PHRASES);

  for (const ruleId of textRuleIds) {
    const rule = rules.find((r) => r.id === ruleId);
    if (!rule) continue;

    it(`${ruleId}: text with no trigger vocabulary returns []`, () => {
      fc.assert(
        fc.property(safeTextArb, (input) => {
          const spans = rule.match(input);
          return spans.length === 0;
        }),
        { numRuns: 100 }
      );
    });
  }
});

// ─── Property 2 (EcoCash variant) ────────────────────────────────────────────

describe('Property 2 — Fake_EcoCash_Link: legitimate EcoCash URLs are not flagged', () => {
  // Feature: unmask, Property 2

  const rule = rules.find((r) => r.id === 'Fake_EcoCash_Link');

  const pathArb = fc.stringOf(
    fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz/0123456789-_'.split('')),
    { minLength: 0, maxLength: 30 }
  );

  const legitimateHostArb = fc.constantFrom(
    'ecocash.co.zw',
    'ecocashholdings.co.zw',
    'www.ecocash.co.zw',
    'www.ecocashholdings.co.zw'
  );

  it('legitimate EcoCash URLs are never flagged', () => {
    fc.assert(
      fc.property(legitimateHostArb, pathArb, (host, path) => {
        const url = `https://${host}/${path}`;
        const spans = rule.match(url);
        return spans.length === 0;
      }),
      { numRuns: 100 }
    );
  });
});
